/** Whitepaperformulier, opvolgmails, afmelden en de nieuwsbrief, tegen PGlite. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createTestDb } from "../helpers/pglite";
import type { Query } from "../../src/lib/db/driver";
import { parseWhitepaperForm, type WhitepaperForm } from "../../src/lib/domain/whitepaper";
import { followUpKey, processWhitepaperFollowUps, requestWhitepaper, unsubscribe } from "../../src/lib/services/whitepaper";
import { sendNewsletter } from "../../src/lib/services/newsletter";
import { WHITEPAPER } from "../../src/lib/content/whitepaper";

process.env.DEMO_MODE = "true"; // er wordt niets echt verstuurd
const BASE = "https://admin.gligor.example";
const NOW = new Date("2026-12-16T10:00:00Z");
const DAY = 86_400_000;

type Db = Awaited<ReturnType<typeof createTestDb>>;
const run = <T,>(db: Db, fn: (q: Query) => Promise<T>) => db.driver.transaction(null, fn);
const form = (over: Partial<WhitepaperForm> = {}): WhitepaperForm => ({
  naam: "Sanne Bakker",
  email: "sanne@kapsalon.example",
  bedrijf: "Kapsalon Sanne",
  ai: "soms",
  nieuwsbrief: false,
  ...over,
});

test("formulier: honeypot, verplichte velden, vinkje en AI-gebruik", () => {
  assert.equal(parseWhitepaperForm({ naam: "x", email: "x@y.nl", website: "spam" }).kind, "spam");
  const bad = parseWhitepaperForm({ naam: "", email: "x@y.nl" });
  assert.equal(bad.kind, "invalid");
  const ok = parseWhitepaperForm({ naam: " Sanne ", email: " Sanne@Kapsalon.Example ", ai: "dagelijks", nieuwsbrief: "on" });
  assert.equal(ok.kind, "ok");
  if (ok.kind === "ok") {
    assert.equal(ok.data.email, "sanne@kapsalon.example");
    assert.equal(ok.data.ai, "dagelijks");
    assert.equal(ok.data.nieuwsbrief, true);
  }
  const noBox = parseWhitepaperForm({ naam: "Sanne", email: "s@k.nl" });
  assert.ok(noBox.kind === "ok" && noBox.data.nieuwsbrief === false);
  assert.equal(parseWhitepaperForm({ naam: "Sanne", email: "s@k.nl", ai: "altijd" }).kind, "invalid");
});

test("aanvraag: lead, mailinglijst, belactie, mail met de PDF en twee geplande opvolgmails", async () => {
  const db = await createTestDb();
  const r = await run(db, (q) => requestWhitepaper(q, form(), NOW, BASE));
  assert.equal(r.created, true);
  assert.equal(r.mail, "verzonden");

  const [client] = await db.raw<{ stage: string; lead_source: string; company: string }>("select stage, lead_source, company from clients");
  assert.deepEqual(client, { stage: "lead", lead_source: "whitepaper", company: "Kapsalon Sanne" });

  const [sub] = await db.raw<{ newsletter_consent: boolean; ai_usage: string; whitepaper_sent_at: string | null; source: string }>(
    "select newsletter_consent, ai_usage, whitepaper_sent_at, source from subscribers",
  );
  assert.equal(sub.newsletter_consent, false);
  assert.equal(sub.ai_usage, "soms");
  assert.equal(sub.source, "whitepaper");
  assert.ok(sub.whitepaper_sent_at);

  const tasks = await db.raw<{ title: string }>("select title from tasks");
  assert.deepEqual(tasks.map((t) => t.title), ["Bel Sanne Bakker: whitepaper gedownload"]);

  const mails = await db.raw<{ status: string; body: string; automation_key: string | null; scheduled_for: string | null }>(
    "select status, body, automation_key, scheduled_for from emails where kind = 'whitepaper' order by scheduled_for nulls first",
  );
  assert.equal(mails.length, 3);
  assert.equal(mails[0].status, "verzonden");
  assert.ok(mails[0].body.includes(WHITEPAPER.url));
  assert.match(mails[0].body, /^Hoi Sanne,/);
  assert.match(mails[0].body, /af en toe/);
  assert.doesNotMatch(mails[0].body, /afmelden/i);
  assert.deepEqual(mails.slice(1).map((m) => m.status), ["gepland", "gepland"]);
  assert.ok(mails[1].automation_key?.startsWith("whitepaper-dag3:"));
  assert.match(mails[2].body, /api\/afmelden\?t=[a-f0-9]{32}/);
});

test("tweede aanvraag: geen dubbele belactie of opvolgmails, vinkje telt alsnog", async () => {
  const db = await createTestDb();
  await run(db, (q) => requestWhitepaper(q, form(), NOW, BASE));
  const r = await run(db, (q) => requestWhitepaper(q, form({ nieuwsbrief: true }), NOW, BASE));
  assert.equal(r.created, false);
  assert.equal((await db.raw("select 1 from tasks")).length, 1);
  assert.equal((await db.raw("select 1 from emails where status = 'gepland'")).length, 2);
  const [sub] = await db.raw<{ newsletter_consent: boolean; consent_at: string | null }>("select newsletter_consent, consent_at from subscribers");
  assert.equal(sub.newsletter_consent, true);
  assert.ok(sub.consent_at);
});

test("opvolgmails: versturen op de dag zelf, annuleren na een afspraak", async () => {
  const db = await createTestDb();
  await run(db, (q) => requestWhitepaper(q, form(), NOW, BASE));
  await run(db, (q) => requestWhitepaper(q, form({ naam: "Piet", email: "piet@bouw.example", bedrijf: "" }), NOW, BASE));

  // Dag 2: nog niets.
  let res = await run(db, (q) => processWhitepaperFollowUps(q, new Date(NOW.getTime() + 2 * DAY), BASE));
  assert.deepEqual(res, { sent: 0, cancelled: 0, failed: 0 });

  // Piet plant een afspraak: geen opvolgmails meer voor hem.
  await db.raw("update clients set stage = 'kennismaking' where email = 'piet@bouw.example'");
  res = await run(db, (q) => processWhitepaperFollowUps(q, new Date(NOW.getTime() + 3 * DAY), BASE));
  assert.deepEqual(res, { sent: 1, cancelled: 1, failed: 0 });

  res = await run(db, (q) => processWhitepaperFollowUps(q, new Date(NOW.getTime() + 8 * DAY), BASE));
  assert.deepEqual(res, { sent: 1, cancelled: 1, failed: 0 });
  const left = await db.raw("select 1 from emails where status = 'gepland'");
  assert.equal(left.length, 0);
});

test("afmelden: opvolgmails vervallen, nieuwsbrief alleen naar wie mag", async () => {
  const db = await createTestDb();
  await run(db, (q) => requestWhitepaper(q, form({ nieuwsbrief: true }), NOW, BASE));
  await run(db, (q) => requestWhitepaper(q, form({ naam: "Piet", email: "piet@bouw.example", nieuwsbrief: false }), NOW, BASE));
  await run(db, (q) => requestWhitepaper(q, form({ naam: "Joke", email: "joke@bloem.example", nieuwsbrief: true }), NOW, BASE));
  // Een actieve klant krijgt de nieuwsbrief zonder vinkje.
  await db.raw(
    "insert into clients (company, owner_name, first_name, email, stage) values ('Bakkerij De Vries', 'Anna de Vries', 'Anna', 'anna@bakkerij.example', 'doorlopend')",
  );

  const [{ unsubscribe_token }] = await db.raw<{ unsubscribe_token: string }>("select unsubscribe_token from subscribers where email = 'joke@bloem.example'");
  assert.equal(await run(db, (q) => unsubscribe(q, unsubscribe_token)), true);
  assert.equal(await run(db, (q) => unsubscribe(q, "0".repeat(32))), false);
  assert.equal(await run(db, (q) => unsubscribe(q, "'; drop table subscribers; --")), false);
  const jokePlanned = await db.raw("select 1 from emails where to_email = 'joke@bloem.example' and status = 'gepland'");
  assert.equal(jokePlanned.length, 0);

  const n = await run(db, (q) => sendNewsletter(q, "AI-tip van de maand", "Hoi {{voornaam}},\n\nTip.", BASE));
  assert.equal(n, 2);
  const sent = await db.raw<{ to_email: string; body: string }>("select to_email, body from emails where kind = 'nieuwsbrief' order by to_email");
  assert.deepEqual(sent.map((s) => s.to_email), ["anna@bakkerij.example", "sanne@kapsalon.example"]);
  assert.match(sent[0].body, /^Hoi Anna,/);
  assert.match(sent[1].body, /^Hoi Sanne,/);
  for (const s of sent) assert.match(s.body, /api\/afmelden\?t=[a-f0-9]{32}$/);
});

test("AVG: een klant vergeten haalt hem van de mailinglijst", async () => {
  const db = await createTestDb();
  const r = await run(db, (q) => requestWhitepaper(q, form({ nieuwsbrief: true }), NOW, BASE));
  await db.raw("select public.forget_client($1)", [r.clientId]);
  assert.equal((await db.raw("select 1 from subscribers")).length, 0);
});

test("follow-up-sleutel is stabiel", () => {
  assert.equal(followUpKey("dag3", "abc"), "whitepaper-dag3:abc");
});
