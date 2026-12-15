/** Cal.com-afspraken tegen PGlite: webhook (handtekening, nieuw, verplaatst, geannuleerd, upsert), synchronisatie en RLS. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createTestDb, ADMIN_CLAIMS } from "../helpers/pglite";
import { processCalWebhook } from "../../src/lib/services/cal-webhook";
import { syncCalBookings } from "../../src/lib/services/leads";
import { bookingsForClient, bookingsOnDay, fetchCalBookings, lastBookingReceived, listBookings } from "../../src/lib/services/bookings";
import { parseApiBooking } from "../../src/lib/domain/bookings";
import { amsDate } from "../../src/lib/domain/dates";

process.env.DEMO_MODE = "true";
const SECRET = "test-geheim";
const sign = (body: string, secret = SECRET) => createHmac("sha256", secret).update(body).digest("hex");
const inDays = (d: number, hour = 10) => {
  const t = new Date(Date.now() + d * 86_400_000);
  t.setUTCHours(hour, 0, 0, 0);
  return t.toISOString();
};

function calBody(trigger: string, payload: Record<string, unknown>) {
  return JSON.stringify({
    triggerEvent: trigger,
    createdAt: new Date().toISOString(),
    payload: {
      title: "Kennismaking",
      attendees: [{ name: "Sanne Bakker", email: "Sanne@Kapsalon.example", timeZone: "Europe/Amsterdam" }],
      responses: { notes: { value: "Graag over WhatsApp" } },
      ...payload,
    },
  });
}

test("webhook: zonder geheim of met een verkeerde handtekening 401 en niets opgeslagen", async () => {
  const db = await createTestDb();
  const body = calBody("BOOKING_CREATED", { uid: "a1", startTime: inDays(2), endTime: inDays(2, 11) });
  const run = <T,>(fn: (q: import("../../src/lib/db/driver").Query) => Promise<T>) => db.driver.transaction(null, fn);

  for (const attempt of [
    { secret: undefined, signature: sign(body) },
    { secret: "", signature: sign(body) },
    { secret: SECRET, signature: null },
    { secret: SECRET, signature: sign(body, "ander-geheim") },
    { secret: SECRET, signature: sign(body + " ") },
  ]) {
    const r = await processCalWebhook({ rawBody: body, ...attempt, run });
    assert.equal(r.status, 401);
  }
  const [{ n }] = await db.raw<{ n: number }>("select (select count(*) from bookings)::int + (select count(*) from clients)::int + (select count(*) from tasks)::int as n");
  assert.equal(n, 0, "niets geschreven");

  const ok = await processCalWebhook({ rawBody: body, signature: sign(body), secret: SECRET, run });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.action, "geboekt");
  await db.close();
});

test("webhook: nieuw, nog een keer (upsert), verplaatsen en annuleren", async () => {
  const db = await createTestDb();
  const run = <T,>(fn: (q: import("../../src/lib/db/driver").Query) => Promise<T>) => db.driver.transaction(null, fn);
  const send = (trigger: string, payload: Record<string, unknown>) => {
    const body = calBody(trigger, payload);
    return processCalWebhook({ rawBody: body, signature: sign(body), secret: SECRET, run });
  };

  // Nieuw, met vergaderlink.
  const created = { uid: "b1", startTime: inDays(3), endTime: inDays(3, 11), metadata: { videoCallUrl: "https://app.cal.com/video/b1" } };
  const r1 = await send("BOOKING_CREATED", created);
  const clientId = r1.body.clientId as string;
  assert.ok(clientId);
  // Dezelfde webhook nog een keer: één afspraak, één logboekregel.
  await send("BOOKING_CREATED", created);

  await db.as(ADMIN_CLAIMS, async (q) => {
    const rows = await bookingsForClient(q, clientId);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].status, "gepland");
    assert.equal(rows[0].email, "sanne@kapsalon.example");
    assert.equal(rows[0].meeting_url, "https://app.cal.com/video/b1");
    assert.equal(rows[0].notes, "Graag over WhatsApp");
    assert.ok(rows[0].end_at);
    const [c] = await q<{ stage: string; lead_source: string }>("select stage, lead_source from clients where id = $1", [clientId]);
    assert.deepEqual([c.stage, c.lead_source], ["kennismaking", "cal"]);
    const logs = await q("select 1 from log_entries where client_id = $1 and summary like 'Afspraak geboekt%'", [clientId]);
    assert.equal(logs.length, 1, "geen dubbele logboekregel");
    const [t] = await q<{ due_date: string; status: string }>("select due_date, status from tasks where automation_key = 'cal:b1'");
    assert.equal(t.status, "open");
    assert.equal(t.due_date, amsDate(new Date(created.startTime)));
  });

  // Verplaatsen: nieuwe uid, de oude wordt "verplaatst".
  const r2 = await send("BOOKING_RESCHEDULED", { uid: "b2", rescheduleUid: "b1", startTime: inDays(5), endTime: inDays(5, 11) });
  assert.equal(r2.body.action, "verplaatst");
  // Annuleren van de nieuwe (zonder naam in de payload: de naam blijft staan).
  const r3 = await send("BOOKING_CANCELLED", { uid: "b2", startTime: inDays(5), attendees: [{ name: "", email: "sanne@kapsalon.example" }] });
  assert.equal(r3.body.action, "geannuleerd");

  await db.as(ADMIN_CLAIMS, async (q) => {
    const rows = await bookingsForClient(q, clientId);
    const byUid = Object.fromEntries(rows.map((r) => [r.uid, r]));
    assert.equal(byUid.b1.status, "verplaatst");
    assert.equal(byUid.b2.status, "geannuleerd");
    assert.equal(byUid.b2.previous_uid, "b1");
    assert.equal(byUid.b2.name, "Sanne Bakker");
    const tasks = await q<{ automation_key: string; status: string }>("select automation_key, status from tasks where automation_key like 'cal:%' order by automation_key");
    assert.deepEqual(tasks.map((t) => t.status), ["klaar", "klaar"]);
    const cancelled = await q("select 1 from log_entries where client_id = $1 and summary like 'Afspraak geannuleerd%'", [clientId]);
    assert.equal(cancelled.length, 1);
    assert.ok(await lastBookingReceived(q));
  });
  await db.close();
});

test("synchroniseren: gemiste boekingen erbij, bestaande bijwerken, geen dubbele afspraken", async () => {
  const db = await createTestDb();
  const today = amsDate(new Date());
  const apiRow = (uid: string, start: string, extra: Record<string, unknown> = {}) => ({
    id: 1,
    uid,
    title: "Kennismaking",
    status: "accepted",
    start,
    end: new Date(new Date(start).getTime() + 30 * 60_000).toISOString(),
    duration: 30,
    location: "https://meet.google.com/abc-defg-hij",
    attendees: [{ name: "Joost Visser", email: "joost@visser.example", timeZone: "Europe/Amsterdam", phoneNumber: "+31612345678" }],
    bookingFieldsResponses: { notes: "Offertes" },
    createdAt: start,
    updatedAt: start,
    ...extra,
  });

  // Nep-Cal.com: twee pagina's, en de juiste headers.
  const calls: URL[] = [];
  const fakeFetch = (async (url: URL, init?: RequestInit) => {
    calls.push(url);
    const headers = init?.headers as Record<string, string>;
    assert.equal(headers["cal-api-version"], "2024-08-13");
    assert.match(headers.Authorization, /^Bearer /);
    const skip = Number(url.searchParams.get("skip"));
    const data = skip === 0 ? [apiRow("s1", inDays(3)), apiRow("s2", inDays(-3))] : [apiRow("s3", inDays(2), { status: "cancelled" })];
    return new Response(JSON.stringify({ status: "success", data, pagination: { hasNextPage: skip === 0 } }), { status: 200 });
  }) as typeof fetch;

  const fetched = await fetchCalBookings("cal_test_dummy", new Date(Date.now() - 30 * 86_400_000), fakeFetch);
  assert.equal(fetched.length, 3);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].searchParams.get("status"), "upcoming,past,cancelled");

  await db.as(ADMIN_CLAIMS, async (q) => {
    const first = await syncCalBookings(q, fetched, new Date());
    assert.deepEqual([first.added, first.updated], [3, 0]);
    const again = await syncCalBookings(q, fetched, new Date());
    assert.deepEqual([again.added, again.updated], [0, 3]);
    const all = await listBookings(q);
    assert.equal(all.length, 3);
    const s1 = all.find((b) => b.uid === "s1")!;
    assert.equal(s1.company, "Visser", "komende boeking maakt een lead aan");
    assert.equal(s1.meeting_url, "https://meet.google.com/abc-defg-hij");
    assert.equal(s1.phone, "+31612345678");
    assert.equal(all.find((b) => b.uid === "s3")!.status, "geannuleerd");
    const [{ n }] = await q<{ n: number }>("select count(*)::int as n from log_entries where summary like 'Afspraak geboekt%'");
    assert.equal(n, 1, "alleen de komende, geplande boeking geeft een logboekregel");
    assert.equal((await bookingsOnDay(q, today)).length, 0);
    const [{ value }] = await q<{ value: string }>("select value #>> '{}' as value from settings where key = 'cal_last_sync'");
    assert.ok(value);
  });

  // Fout van Cal.com: duidelijke melding.
  const denied = (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch;
  await assert.rejects(fetchCalBookings("cal_test_dummy", new Date(), denied), /CAL_API_KEY/);
  assert.equal(parseApiBooking({ uid: "x" }), null);
  await db.close();
});

test("RLS: zonder beheerder geen afspraken lezen", async () => {
  const db = await createTestDb();
  await db.raw("insert into bookings (uid, start_at, email) values ('r1', now(), 'a@b.example')");
  const rows = await db.as({ sub: "22222222-2222-4222-8222-222222222222", aal: "aal2", role: "authenticated" }, (q) => q("select * from bookings"));
  assert.equal(rows.length, 0);
  const admin = await db.as(ADMIN_CLAIMS, (q) => q("select * from bookings"));
  assert.equal(admin.length, 1);
  await db.close();
});
