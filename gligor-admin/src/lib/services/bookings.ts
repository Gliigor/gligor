/** Cal.com-afspraken: opslaan (webhook en synchronisatie), lijsten en de API-koppeling. */
import type { Query } from "../db/driver";
import { amsDate } from "../domain/dates";
import {
  CAL_API_BASE,
  CAL_API_VERSION,
  parseApiBookingList,
  type BookingInput,
  type BookingStatus,
} from "../domain/bookings";

export interface BookingRow {
  id: string;
  uid: string;
  client_id: string | null;
  title: string;
  start_at: string;
  end_at: string | null;
  name: string;
  email: string;
  phone: string | null;
  notes: string;
  meeting_url: string | null;
  status: BookingStatus;
  previous_uid: string | null;
  created_at: string;
  updated_at: string;
}

/** Afspraak met de bedrijfsnaam van de klant erbij. */
export type BookingListRow = BookingRow & { company: string | null };

const COLUMNS = "b.id, b.uid, b.client_id, b.title, b.start_at, b.end_at, b.name, b.email, b.phone, b.notes, b.meeting_url, b.status, b.previous_uid, b.created_at, b.updated_at";

export async function findBooking(q: Query, uid: string): Promise<BookingRow | null> {
  const [row] = await q<BookingRow>(`select ${COLUMNS} from bookings b where b.uid = $1`, [uid]);
  return row ?? null;
}

/**
 * Slaat een afspraak op of werkt hem bij (op uid). Lege velden overschrijven
 * niets wat we al wisten, zodat een kale annulering de naam niet wist.
 */
export async function upsertBooking(q: Query, b: BookingInput, clientId: string | null): Promise<BookingRow> {
  const [row] = await q<BookingRow>(
    `insert into bookings as b (uid, client_id, title, start_at, end_at, name, email, phone, notes, meeting_url, status, previous_uid, raw)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
     on conflict (uid) do update set
       client_id = coalesce(excluded.client_id, b.client_id),
       title = coalesce(nullif(excluded.title, ''), b.title),
       start_at = excluded.start_at,
       end_at = coalesce(excluded.end_at, b.end_at),
       name = coalesce(nullif(excluded.name, ''), b.name),
       email = coalesce(nullif(excluded.email, ''), b.email),
       phone = coalesce(excluded.phone, b.phone),
       notes = coalesce(nullif(excluded.notes, ''), b.notes),
       meeting_url = coalesce(excluded.meeting_url, b.meeting_url),
       status = excluded.status,
       previous_uid = coalesce(excluded.previous_uid, b.previous_uid),
       raw = excluded.raw
     returning ${COLUMNS.replaceAll("b.", "")}`,
    [
      b.uid,
      clientId,
      b.title,
      b.startAt,
      b.endAt,
      b.name,
      b.email,
      b.phone,
      b.notes,
      b.meetingUrl,
      b.status,
      b.previousUid,
      JSON.stringify(b.raw ?? {}),
    ],
  );
  return row;
}

/** Een verplaatste boeking: de oude krijgt status "verplaatst" (als we hem kennen). */
export async function markRescheduled(q: Query, previousUid: string): Promise<void> {
  await q("update bookings set status = 'verplaatst' where uid = $1 and status <> 'verplaatst'", [previousUid]);
}

/** Alle afspraken voor de pagina Afspraken (nieuwste bovenaan per groep, de pagina sorteert zelf). */
export async function listBookings(q: Query, limit = 500): Promise<BookingListRow[]> {
  return q<BookingListRow>(
    `select ${COLUMNS}, c.company from bookings b left join clients c on c.id = b.client_id
     order by b.start_at desc limit $1`,
    [limit],
  );
}

export async function bookingsForClient(q: Query, clientId: string): Promise<BookingRow[]> {
  return q<BookingRow>(`select ${COLUMNS} from bookings b where b.client_id = $1 order by b.start_at desc`, [clientId]);
}

/** Geplande afspraken die vandaag (Amsterdamse tijd) beginnen. */
export async function bookingsOnDay(q: Query, day: string): Promise<BookingListRow[]> {
  const rows = await q<BookingListRow>(
    `select ${COLUMNS}, c.company from bookings b left join clients c on c.id = b.client_id
     where b.status = 'gepland' and b.start_at >= ($1::date - 1) and b.start_at < ($1::date + 2)
     order by b.start_at`,
    [day],
  );
  return rows.filter((r) => amsDate(new Date(r.start_at)) === day);
}

/** Wanneer kwam de laatste boeking binnen (webhook of synchronisatie)? */
export async function lastBookingReceived(q: Query): Promise<string | null> {
  const [row] = await q<{ at: string | null }>("select max(created_at) as at from bookings");
  return row?.at ?? null;
}

// ---------------------------------------------------------------------------
// Cal.com API v2
// ---------------------------------------------------------------------------

export const calApiKey = () => process.env.CAL_API_KEY?.trim() || null;

/**
 * Haalt boekingen op via GET /v2/bookings: alles vanaf `since` (komend, geweest
 * en geannuleerd), per 100, hooguit `maxPages` pagina's.
 */
export async function fetchCalBookings(
  apiKey: string,
  since: Date,
  fetchImpl: typeof fetch = fetch,
  maxPages = 5,
): Promise<BookingInput[]> {
  const all: BookingInput[] = [];
  const take = 100;
  for (let page = 0; page < maxPages; page++) {
    const url = new URL(`${CAL_API_BASE}/bookings`);
    url.searchParams.set("status", "upcoming,past,cancelled");
    url.searchParams.set("afterStart", since.toISOString());
    url.searchParams.set("sortStart", "asc");
    url.searchParams.set("take", String(take));
    url.searchParams.set("skip", String(page * take));
    const res = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${apiKey}`, "cal-api-version": CAL_API_VERSION },
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(
        res.status === 401 || res.status === 403
          ? "Cal.com weigert de API-sleutel. Controleer CAL_API_KEY."
          : `Cal.com gaf een fout (${res.status}).`,
      );
    }
    const { bookings, hasNextPage } = parseApiBookingList(await res.json());
    all.push(...bookings);
    if (!hasNextPage || bookings.length === 0) break;
  }
  return all;
}
