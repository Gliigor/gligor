/**
 * Whitepaper op gligor.ai: de aanvraag (lead, mailinglijst, belactie, mail met
 * de PDF), de twee opvolgmails en afmelden.
 *
 * Opvolgmails staan als "gepland" in emails (soort "whitepaper"). De dagelijkse
 * job verstuurt ze op de dag zelf, maar alleen zolang de lead nog in fase "Lead"
 * staat en zich niet heeft afgemeld. Plant iemand een afspraak (Cal.com zet hem
 * op "Kennismaking"), dan worden ze geannuleerd.
 */
import type { Query } from "../db/driver";
import type { ClientRow, EmailRow } from "../types";
import { amsDate, amsTime, addWorkingDays } from "../domain/dates";
import { leadCompany } from "../domain/leads";
import { unsubscribeUrl, whitepaperMail, type AiUsage, type WhitepaperForm } from "../domain/whitepaper";
import type { MailContent } from "../domain/kennismaking";
import { MAIL_DOWNLOAD, OPVOLGMAILS, WHITEPAPER } from "../content/whitepaper";
import { formatDate } from "../format";
import { findOrCreateLead } from "./leads";
import { sendEmail } from "./emails";

export interface SubscriberRow {
  id: string;
  email: string;
  name: string;
  company: string;
  client_id: string | null;
  source: "whitepaper" | "klant" | "handmatig";
  ai_usage: AiUsage | null;
  newsletter_consent: boolean;
  consent_at: string | null;
  whitepaper_sent_at: string | null;
  unsubscribe_token: string;
  unsubscribed_at: string | null;
  created_at: string;
}

const AI_LABEL: Record<AiUsage, string> = { nee: "nog niet", soms: "af en toe", dagelijks: "dagelijks" };
const sender = () => `${WHITEPAPER.afzender.naam} <${WHITEPAPER.afzender.email}>`;
export const followUpKey = (stap: string, subscriberId: string) => `whitepaper-${stap}:${subscriberId}`;

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function render(mail: MailContent): Promise<string> {
  const { renderKennismakingEmail } = await import("../email/KennismakingEmail");
  return renderKennismakingEmail(mail);
}

/** Voegt iemand toe aan de mailinglijst, of werkt de bestaande regel bij. */
export async function upsertSubscriber(
  q: Query,
  input: { email: string; name: string; company: string; clientId: string | null; source: SubscriberRow["source"]; ai?: AiUsage | null; consent: boolean },
): Promise<SubscriberRow> {
  const [row] = await q<SubscriberRow>(
    `insert into subscribers (email, name, company, client_id, source, ai_usage, newsletter_consent, consent_at)
     values ($1, $2, $3, $4, $5, $6, $7, case when $7 then now() end)
     on conflict ((lower(email))) do update set
       name = case when excluded.name <> '' then excluded.name else subscribers.name end,
       company = case when excluded.company <> '' then excluded.company else subscribers.company end,
       client_id = coalesce(subscribers.client_id, excluded.client_id),
       ai_usage = coalesce(excluded.ai_usage, subscribers.ai_usage),
       newsletter_consent = subscribers.newsletter_consent or excluded.newsletter_consent,
       consent_at = case when excluded.newsletter_consent and not subscribers.newsletter_consent then now() else subscribers.consent_at end,
       -- Opnieuw aangemeld met het vinkje: dan geldt de afmelding niet meer.
       unsubscribed_at = case when excluded.newsletter_consent then null else subscribers.unsubscribed_at end
     returning *`,
    [input.email.toLowerCase(), input.name, input.company, input.clientId, input.source, input.ai ?? null, input.consent],
  );
  return row;
}

export interface WhitepaperResult {
  clientId: string;
  subscriberId: string;
  created: boolean;
  mail: "verzonden" | "mislukt";
}

/**
 * Formulier op gligor.ai: lead (of bestaande klant), mailinglijst, logboek,
 * belactie in Vandaag, de mail met de whitepaper en de opvolgmails.
 */
export async function requestWhitepaper(q: Query, form: WhitepaperForm, now: Date, baseUrl: string): Promise<WhitepaperResult> {
  const today = amsDate(now);
  const company = leadCompany(form);
  const { client, created } = await findOrCreateLead(q, { name: form.naam, email: form.email, company, source: "whitepaper" }, today);
  const sub = await upsertSubscriber(q, {
    email: form.email,
    name: form.naam,
    company: form.bedrijf,
    clientId: client.id,
    source: "whitepaper",
    ai: form.ai || null,
    consent: form.nieuwsbrief,
  });

  const ai = form.ai ? AI_LABEL[form.ai] : "niet ingevuld";
  await q(
    `insert into log_entries (client_id, type, summary, source, occurred_at) values ($1, 'notitie', $2, 'systeem', $3)`,
    [client.id, `Whitepaper aangevraagd via de website. Gebruikt AI: ${ai}. Nieuwsbrief: ${form.nieuwsbrief ? "ja" : "nee"}.`, now.toISOString()],
  );

  if (client.stage === "lead") {
    await q(
      `insert into tasks (client_id, title, due_date, source, automation_key, details)
       values ($1, $2, $3, 'lead', $4, $5) on conflict (automation_key) do nothing`,
      [
        client.id,
        `Bel ${form.naam}: whitepaper gedownload`,
        today,
        `whitepaper-bellen:${client.id}`,
        `Bellen of mailen binnen 1 werkdag (uiterlijk ${formatDate(addWorkingDays(today, 1))}), nu het nog vers is. Gebruikt AI: ${ai}.` +
          (form.bedrijf ? ` Bedrijf: ${form.bedrijf}.` : ""),
      ],
    );
  }

  // De whitepaper zelf: die is gevraagd, dus altijd versturen (ook na een eerdere afmelding).
  const mail = whitepaperMail(MAIL_DOWNLOAD, { name: form.naam, company: form.bedrijf, ai: form.ai });
  const [row] = await q<EmailRow>(
    `insert into emails (client_id, kind, to_email, subject, body, status, from_email)
     values ($1, 'whitepaper', $2, $3, $4, 'concept', $5) returning *`,
    [client.id, form.email, mail.subject, mail.text, sender()],
  );
  let status: WhitepaperResult["mail"] = "verzonden";
  try {
    await sendEmail(q, row.id, undefined, { html: await render(mail) });
    await q("update subscribers set whitepaper_sent_at = now() where id = $1", [sub.id]);
  } catch (err) {
    // De lead en de belactie staan er; de mail staat als "mislukt" in het dashboard.
    console.error("[whitepaper] mail niet verstuurd:", err);
    status = "mislukt";
  }

  // Opvolgmails alleen voor nieuwe leads die zich niet hebben afgemeld.
  if (client.stage === "lead" && !sub.unsubscribed_at) {
    for (const f of OPVOLGMAILS) {
      const text = whitepaperMail(f.tekst, { name: form.naam, company: form.bedrijf, ai: form.ai, unsubscribeUrl: unsubscribeUrl(baseUrl, sub.unsubscribe_token) });
      await q(
        `insert into emails (client_id, kind, to_email, subject, body, status, scheduled_for, automation_key, from_email)
         values ($1, 'whitepaper', $2, $3, $4, 'gepland', $5, $6, $7) on conflict (automation_key) do nothing`,
        [client.id, form.email, text.subject, text.text, amsTime(addDays(today, f.dagen), 8).toISOString(), followUpKey(f.stap, sub.id), sender()],
      );
    }
  }
  return { clientId: client.id, subscriberId: sub.id, created, mail: status };
}

/**
 * Dagelijkse job: geplande opvolgmails van de whitepaper versturen, of annuleren
 * als de lead al een afspraak heeft (niet meer in fase "Lead") of zich afmeldde.
 */
export async function processWhitepaperFollowUps(q: Query, now: Date, baseUrl: string): Promise<{ sent: number; cancelled: number; failed: number }> {
  const due = await q<EmailRow & { stage: ClientRow["stage"] | null }>(
    `select e.*, c.stage from emails e left join clients c on c.id = e.client_id
     where e.kind = 'whitepaper' and e.status = 'gepland' and e.scheduled_for <= $1`,
    [now.toISOString()],
  );
  let sent = 0;
  let cancelled = 0;
  let failed = 0;
  for (const e of due) {
    const [sub] = await q<SubscriberRow>("select * from subscribers where lower(email) = lower($1)", [e.to_email]);
    const step = OPVOLGMAILS.find((f) => e.automation_key === followUpKey(f.stap, sub?.id ?? ""));
    if (!sub || sub.unsubscribed_at || e.stage !== "lead" || !step) {
      await q("update emails set status = 'geannuleerd' where id = $1", [e.id]);
      cancelled++;
      continue;
    }
    const link = unsubscribeUrl(baseUrl, sub.unsubscribe_token);
    const mail = whitepaperMail(step.tekst, { name: sub.name, company: sub.company, ai: sub.ai_usage, unsubscribeUrl: link });
    try {
      await q("update emails set subject = $2, body = $3 where id = $1", [e.id, mail.subject, mail.text]);
      await sendEmail(q, e.id, undefined, { html: await render(mail), listUnsubscribe: link });
      sent++;
    } catch {
      failed++;
    }
  }
  return { sent, cancelled, failed };
}

/** Afmelden via de link in een mail. Geeft false bij een onbekende link. */
export async function unsubscribe(q: Query, token: string): Promise<boolean> {
  if (!/^[a-f0-9]{32}$/i.test(token)) return false;
  const [sub] = await q<SubscriberRow>(
    `update subscribers set unsubscribed_at = coalesce(unsubscribed_at, now()), newsletter_consent = false
     where unsubscribe_token = $1 returning *`,
    [token],
  );
  if (!sub) return false;
  await q("update emails set status = 'geannuleerd' where kind = 'whitepaper' and status = 'gepland' and lower(to_email) = lower($1)", [sub.email]);
  if (sub.client_id) {
    await q("insert into log_entries (client_id, type, summary, source) values ($1, 'notitie', 'Afgemeld voor de mailinglijst.', 'systeem')", [
      sub.client_id,
    ]);
  }
  return true;
}

/** Aantallen voor het dashboard. */
export async function mailingListStats(q: Query): Promise<{ total: number; consent: number; clients: number; unsubscribed: number }> {
  const [r] = await q<{ total: number; consent: number; clients: number; unsubscribed: number }>(
    `select count(*)::int as total,
            count(*) filter (where newsletter_consent and unsubscribed_at is null)::int as consent,
            count(*) filter (where source = 'klant')::int as clients,
            count(*) filter (where unsubscribed_at is not null)::int as unsubscribed
     from subscribers`,
  );
  return r;
}
