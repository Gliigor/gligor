/**
 * Nieuwsbrief naar de mailinglijst: actieve klanten (als bestaande klant) en
 * iedereen die zich met het vinkje heeft aangemeld. Wie zich afmeldde krijgt
 * niets. Elke mail heeft een afmeldlink; bij klanten komt hij in het logboek.
 */
import type { Query } from "../db/driver";
import type { ClientRow, EmailRow } from "../types";
import { ACTIVE_STAGES } from "../config";
import { clientVariables, renderTemplate } from "../domain/templates";
import { splitName } from "../domain/leads";
import { unsubscribeUrl } from "../domain/whitepaper";
import { AFMELDTEKST } from "../content/whitepaper";
import { sendEmail } from "./emails";
import { upsertSubscriber, type SubscriberRow } from "./whitepaper";

/** Vaste lijst uit config.ts (geen invoer van buiten), als SQL-lijst. */
const ACTIVE_SQL = ACTIVE_STAGES.map((st) => `'${st}'`).join(", ");

/** Zet actieve klanten met een e-mailadres op de lijst (als ze er nog niet op staan). */
async function syncClients(q: Query): Promise<void> {
  const clients = await q<ClientRow>(
    `select * from clients where stage in (${ACTIVE_SQL}) and coalesce(email, '') <> ''`,
  );
  for (const c of clients) {
    await upsertSubscriber(q, { email: c.email!, name: c.owner_name, company: c.company, clientId: c.id, source: "klant", consent: false });
  }
}

type Recipient = SubscriberRow & { client: ClientRow | null };

/** Wie krijgt de nieuwsbrief nu? */
export async function newsletterRecipients(q: Query): Promise<Recipient[]> {
  await syncClients(q);
  const rows = await q<SubscriberRow & { c: ClientRow | null }>(
    `select s.*, case when c.id is null then null else to_jsonb(c) end as c from subscribers s left join clients c on c.id = s.client_id
     where s.unsubscribed_at is null
       and (s.newsletter_consent or c.stage in (${ACTIVE_SQL}))
     order by s.created_at`,
  );
  return rows.map(({ c, ...s }) => ({ ...s, client: c }));
}

export async function sendNewsletter(q: Query, subject: string, body: string, baseUrl: string): Promise<number> {
  const recipients = await newsletterRecipients(q);
  let count = 0;
  for (const r of recipients) {
    const vars = r.client
      ? clientVariables(r.client)
      : { voornaam: splitName(r.name).first || "daar", naam: r.name, bedrijf: r.company || "je bedrijf" };
    const link = unsubscribeUrl(baseUrl, r.unsubscribe_token);
    const text = `${renderTemplate(body, vars)}\n\n--\n${AFMELDTEKST} ${link}`;
    const [row] = await q<EmailRow>(
      `insert into emails (client_id, kind, to_email, subject, body, status) values ($1, 'nieuwsbrief', $2, $3, $4, 'concept') returning *`,
      [r.client?.id ?? null, r.email, renderTemplate(subject, vars), text],
    );
    await sendEmail(q, row.id, undefined, { listUnsubscribe: link });
    count++;
  }
  await q("insert into newsletters (subject, body, recipients) values ($1, $2, $3)", [subject, body, count]);
  return count;
}
