/**
 * Mails na een Cal.com-boeking: de bedankmail met drie vragen bij een nieuwe
 * boeking, een korte mail met de nieuwe tijd bij een verplaatsing, en niets bij
 * een annulering. Elke mail heeft een vaste sleutel per boeking
 * (emails.automation_key), dus een herhaalde webhook verstuurt niets dubbel.
 */
import type { Query } from "../db/driver";
import type { EmailRow } from "../types";
import type { CalBooking } from "../domain/leads";
import { movedMail, thanksMail, type MailContent } from "../domain/kennismaking";
import { KENNISMAKING_AFZENDER } from "../content/kennismaking";
import { sendEmail } from "./emails";

export const thanksKey = (uid: string) => `kennismaking-bedankt:${uid}`;
export const movedKey = (uid: string) => `kennismaking-verplaatst:${uid}`;

/** "gligor.ai" <gligor@gligor.ai>: de naam tussen aanhalingstekens, want een punt mag niet los in een afzendernaam. */
const sender = () => `"${KENNISMAKING_AFZENDER.naam.replace(/"/g, "")}" <${KENNISMAKING_AFZENDER.email}>`;

export type BookingMailResult = "bedankmail" | "verplaatsmail" | "al-verstuurd" | "geen" | "mislukt";

async function sendOnce(q: Query, clientId: string, to: string, key: string, mail: MailContent): Promise<BookingMailResult> {
  await q(
    `insert into emails (client_id, kind, to_email, subject, body, status, automation_key, from_email)
     values ($1, 'los', $2, $3, $4, 'concept', $5, $6)
     on conflict (automation_key) do nothing`,
    [clientId, to, mail.subject, mail.text, key, sender()],
  );
  const [row] = await q<EmailRow>("select * from emails where automation_key = $1", [key]);
  if (!row) return "geen";
  if (row.status === "verzonden") return "al-verstuurd";
  try {
    const { renderKennismakingEmail } = await import("../email/KennismakingEmail");
    await sendEmail(q, row.id, undefined, { html: await renderKennismakingEmail(mail) });
    return key.startsWith("kennismaking-bedankt:") ? "bedankmail" : "verplaatsmail";
  } catch (err) {
    // De boeking zelf is opgeslagen; de mail staat als "mislukt" in het dashboard.
    console.error("[kennismaking] mail niet verstuurd:", err);
    return "mislukt";
  }
}

/** Verstuurt de juiste mail bij een webhook-event (hooguit één keer per boeking). */
export async function sendBookingMail(q: Query, b: CalBooking, clientId: string | null): Promise<BookingMailResult> {
  if (b.event === "cancelled" || !clientId || !b.email) return "geen";
  const info = { name: b.name, startAt: b.startTime, location: b.location, meetingUrl: b.meetingUrl, uid: b.uid, bookerUrl: b.bookerUrl };
  const rescheduled = b.event === "rescheduled" || Boolean(b.previousUid);
  if (rescheduled) return sendOnce(q, clientId, b.email, movedKey(b.uid), movedMail(info));
  return sendOnce(q, clientId, b.email, thanksKey(b.uid), thanksMail(info));
}

/**
 * Antwoorden van de klant op de bedankmail: binnenkomende berichten die op die
 * mail reageren (In-Reply-To of References), nieuwste eerst.
 */
export async function preparationAnswers(q: Query, clientId: string): Promise<{ text: string; at: string }[]> {
  const mails = await q<{ message_id: string | null }>(
    "select message_id from emails where client_id = $1 and automation_key like 'kennismaking-%' and message_id is not null",
    [clientId],
  );
  const ids = mails.map((m) => m.message_id).filter((x): x is string => Boolean(x));
  if (!ids.length) return [];
  const rows = await q<{ body_text: string; created_at: string; in_reply_to: string | null; references_header: string | null }>(
    `select m.body_text, m.created_at, m.in_reply_to, m.references_header
     from ticket_messages m join tickets t on t.id = m.ticket_id
     where t.client_id = $1 and m.direction = 'in' order by m.created_at desc`,
    [clientId],
  );
  return rows
    .filter((r) => ids.some((id) => r.in_reply_to === id || (r.references_header ?? "").includes(id)))
    .map((r) => ({ text: r.body_text, at: r.created_at }));
}
