/** De Cal.com-webhook zonder Next.js eromheen, zodat hij te testen is. */
import type { Query } from "../db/driver";
import { parseCalEvent, verifyCalSignature } from "../domain/leads";
import { handleCalBooking } from "./leads";
import { sendBookingMail } from "./kennismaking";

export interface WebhookResult {
  status: number;
  body: Record<string, unknown>;
}

/**
 * Controleert eerst de handtekening (X-Cal-Signature-256). Zonder geheim of met
 * een verkeerde handtekening: 401, en `run` (de database) wordt niet aangeroepen.
 */
export async function processCalWebhook(input: {
  rawBody: string;
  signature: string | null;
  secret: string | undefined;
  run: <T>(fn: (q: Query) => Promise<T>) => Promise<T>;
}): Promise<WebhookResult> {
  const secret = input.secret?.trim();
  if (!secret || !verifyCalSignature(input.rawBody, input.signature, secret)) {
    return { status: 401, body: { error: "ongeldige handtekening" } };
  }
  let json: unknown;
  try {
    json = JSON.parse(input.rawBody);
  } catch {
    return { status: 400, body: { error: "geen JSON" } };
  }
  const booking = parseCalEvent(json);
  if (!booking) return { status: 200, body: { ignored: true } };
  const result = await input.run(async (q) => {
    const r = await handleCalBooking(q, booking);
    // Bedankmail (nieuw) of korte mail met de nieuwe tijd (verplaatst); niets bij annuleren.
    const mail = await sendBookingMail(q, booking, r.clientId);
    return { ...r, mail };
  });
  return { status: 200, body: { ok: true, ...result } };
}
