/** Bedankmail en verplaatsmail na een Cal.com-boeking, antwoorden via inbound, tegen PGlite. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createTestDb, ADMIN_CLAIMS } from "../helpers/pglite";
import type { Query } from "../../src/lib/db/driver";
import { processCalWebhook } from "../../src/lib/services/cal-webhook";
import { movedKey, preparationAnswers, thanksKey } from "../../src/lib/services/kennismaking";
import { ingestInbound } from "../../src/lib/services/tickets";
import { manageLinks, meetingDate, meetingPlace, meetingTime, thanksMail } from "../../src/lib/domain/kennismaking";
import { parseCalEvent } from "../../src/lib/domain/leads";
import { VOORBEREIDINGSVRAGEN } from "../../src/lib/content/kennismaking";

process.env.DEMO_MODE = "true"; // er wordt niets echt verstuurd
const SECRET = "test-geheim";

// Een vaste datum in de wintertijd: 17:00 UTC is 18:00 in Amsterdam.
const START = "2026-12-01T17:00:00Z";
const MOVED = "2026-12-03T08:30:00Z"; // 09:30 in Amsterdam

function hook(db: Awaited<ReturnType<typeof createTestDb>>) {
  const run = <T,>(fn: (q: Query) => Promise<T>) => db.driver.transaction(null, fn);
  return (trigger: string, payload: Record<string, unknown>) => {
    const body = JSON.stringify({
      triggerEvent: trigger,
      payload: {
        title: "Kennismaking",
        attendees: [{ name: "Sanne Bakker", email: "sanne@kapsalon.example" }],
        location: "integrations:google:meet",
        ...payload,
      },
    });
    const signature = createHmac("sha256", SECRET).update(body).digest("hex");
    return processCalWebhook({ rawBody: body, signature, secret: SECRET, run });
  };
}

type Mail = { automation_key: string; status: string; subject: string; body: string; from_email: string; sent_at: string };
const mails = (db: Awaited<ReturnType<typeof createTestDb>>) =>
  db.raw<Mail>("select automation_key, status, subject, body, from_email, sent_at from emails where automation_key like 'kennismaking-%' order by created_at");

test("nieuwe boeking: bedankmail precies één keer, ook bij een herhaalde webhook", async () => {
  const db = await createTestDb();
  const send = hook(db);
  const r1 = await send("BOOKING_CREATED", { uid: "k1", startTime: START, endTime: "2026-12-01T17:30:00Z" });
  assert.equal(r1.body.mail, "bedankmail");
  const r2 = await send("BOOKING_CREATED", { uid: "k1", startTime: START, endTime: "2026-12-01T17:30:00Z" });
  assert.equal(r2.body.mail, "al-verstuurd");

  const sent = await mails(db);
  assert.equal(sent.length, 1);
  const [m] = sent;
  assert.equal(m.automation_key, thanksKey("k1"));
  assert.equal(m.status, "verzonden");
  assert.equal(m.subject, "Bedankt voor je afspraak, alvast 3 vragen");
  assert.equal(m.from_email, "Gligor <gligor@gligor.ai>");
  assert.match(m.body, /^Hoi Sanne,/);
  assert.match(m.body, /op dinsdag 1 december om 18:00\. Online, via de link in je agenda\./);
  for (const vraag of VOORBEREIDINGSVRAGEN) assert.ok(m.body.includes(vraag));
  assert.doesNotMatch(m.body, /AM|PM/);

  const log = await db.raw<{ summary: string }>("select summary from log_entries where summary like 'E-mail verstuurd:%'");
  assert.deepEqual(log.map((l) => l.summary), ["E-mail verstuurd: Bedankt voor je afspraak, alvast 3 vragen"]);
  await db.close();
});

test("verplaatsen: alleen de korte mail met de nieuwe tijd; annuleren: niets", async () => {
  const db = await createTestDb();
  const send = hook(db);
  await send("BOOKING_CREATED", { uid: "k1", startTime: START });
  const moved = await send("BOOKING_RESCHEDULED", { uid: "k2", rescheduleUid: "k1", startTime: MOVED });
  assert.equal(moved.body.mail, "verplaatsmail");
  // Dezelfde verplaatsing nog een keer: niets dubbel.
  await send("BOOKING_RESCHEDULED", { uid: "k2", rescheduleUid: "k1", startTime: MOVED });
  const cancelled = await send("BOOKING_CANCELLED", { uid: "k2", startTime: MOVED });
  assert.equal(cancelled.body.mail, "geen");

  const sent = await mails(db);
  assert.deepEqual(
    sent.map((m) => m.automation_key),
    [thanksKey("k1"), movedKey("k2")],
    "geen nieuwe bedankmail bij verplaatsen, niets bij annuleren",
  );
  assert.equal(sent[1].subject, "Je afspraak is verplaatst");
  assert.match(sent[1].body, /staat nu op donderdag 3 december om 09:30\./);
  assert.ok(!sent[1].body.includes(VOORBEREIDINGSVRAGEN[0]), "de korte mail heeft geen vragen");
  await db.close();
});

test("tijden in 24-uursnotatie in Europe/Amsterdam, ook in de zomertijd", () => {
  assert.equal(meetingTime("2026-12-01T17:00:00Z"), "18:00");
  assert.equal(meetingTime("2026-07-01T17:00:00Z"), "19:00");
  assert.equal(meetingTime("2026-07-01T22:05:00Z"), "00:05");
  assert.equal(meetingDate("2026-07-01T22:05:00Z"), "donderdag 2 juli");
  assert.equal(meetingPlace("Dorpsstraat 1, Zwolle", null), "Ik kom naar: Dorpsstraat 1, Zwolle.");
  assert.equal(meetingPlace("https://meet.google.com/abc", null), "Online, via de link in je agenda.");
  assert.equal(meetingPlace("", "https://app.cal.com/video/x"), "Online, via de link in je agenda.");
  assert.match(thanksMail({ name: "", startAt: START }).text, /^Hoi,\n/);
});

test("antwoord van de klant op de bedankmail komt bij de klant, ook vanaf een ander adres", async () => {
  const db = await createTestDb();
  const r = await hook(db)("BOOKING_CREATED", { uid: "k1", startTime: START });
  const clientId = r.body.clientId as string;
  const [{ message_id }] = await db.raw<{ message_id: string }>("select message_id from emails where automation_key = $1", [thanksKey("k1")]);
  assert.ok(message_id);

  await db.as(ADMIN_CLAIMS, async (q) => {
    const res = await ingestInbound(
      q,
      {
        from: "Sanne <sanne.prive@voorbeeld.example>",
        to: "gligor@gligor.ai",
        subject: "Re: Bedankt voor je afspraak, alvast 3 vragen",
        text: "1. Offertes maken kost me elke week een avond.",
        html: null,
        messageId: "<antwoord-1@voorbeeld.example>",
        inReplyTo: message_id,
        references: message_id,
        receivedAt: new Date().toISOString(),
        attachments: [],
      },
      { save: async () => undefined, path: (t, m, f) => `${t}/${m}/${f}` },
    );
    assert.equal(res.created, "ticket", "geen nieuwe lead, wel een ticket");
    const [t] = await q<{ client_id: string }>("select client_id from tickets where id = $1", [res.ticketId]);
    assert.equal(t.client_id, clientId);
    const answers = await preparationAnswers(q, clientId);
    assert.equal(answers.length, 1);
    assert.match(answers[0].text, /Offertes maken/);
  });
  await db.close();
});

test("links om te verplaatsen en te annuleren, zoals Cal.com ze maakt", async () => {
  const db = await createTestDb();
  const send = hook(db);
  await send("BOOKING_CREATED", { uid: "k1", startTime: START, bookerUrl: "https://cal.com" });
  await send("BOOKING_RESCHEDULED", { uid: "k2", rescheduleUid: "k1", startTime: MOVED });
  const [thanks, moved] = await mails(db);
  assert.match(thanks.body, /Afspraak verplaatsen: https:\/\/cal\.com\/reschedule\/k1\n/);
  assert.match(thanks.body, /Afspraak annuleren: https:\/\/cal\.com\/booking\/k1\?cancel=true$/);
  // De verplaatsmail heeft links voor de nieuwe boeking.
  assert.match(moved.body, /\/reschedule\/k2\n/);
  assert.match(moved.body, /\/booking\/k2\?cancel=true$/);
  await db.close();

  // Zonder bookerUrl, of met iets wat geen https-adres is: de standaard van Cal.com.
  assert.deepEqual(manageLinks("abc"), { reschedule: "https://cal.com/reschedule/abc", cancel: "https://cal.com/booking/abc?cancel=true" });
  const evil = parseCalEvent({
    triggerEvent: "BOOKING_CREATED",
    payload: { uid: "x", startTime: START, bookerUrl: "javascript:alert(1)", attendees: [{ name: "A", email: "a@b.example" }] },
  });
  assert.equal(evil?.bookerUrl, null);
  assert.equal(thanksMail({ name: "A", startAt: START }).manage, undefined, "zonder uid geen links");
});
