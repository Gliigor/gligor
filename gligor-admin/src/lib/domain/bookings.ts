/** Cal.com-afspraken: alles wat zonder database te testen is. */
import { z } from "zod";
import { amsDate } from "./dates";
import { meetingLink } from "./leads";

export type BookingStatus = "gepland" | "verplaatst" | "geannuleerd";

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  gepland: "Gepland",
  verplaatst: "Verplaatst",
  geannuleerd: "Geannuleerd",
};

/** Een afspraak zoals we hem opslaan (uit de webhook of uit de API). */
export interface BookingInput {
  uid: string;
  title: string;
  startAt: string;
  endAt: string | null;
  name: string;
  email: string;
  phone: string | null;
  notes: string;
  meetingUrl: string | null;
  status: BookingStatus;
  previousUid: string | null;
  raw: unknown;
}

// ---------------------------------------------------------------------------
// Cal.com API v2: GET /v2/bookings (cal-api-version 2024-08-13)
// ---------------------------------------------------------------------------

export const CAL_API_BASE = "https://api.cal.com/v2";
export const CAL_API_VERSION = "2024-08-13";

const apiBookingSchema = z.object({
  uid: z.string().min(1),
  title: z.string().optional().default(""),
  description: z.string().nullish(),
  status: z.string().optional().default("accepted"),
  start: z.string().min(1),
  end: z.string().nullish(),
  location: z.string().nullish(),
  meetingUrl: z.string().nullish(),
  rescheduledFromUid: z.string().nullish(),
  rescheduledToUid: z.string().nullish(),
  metadata: z.record(z.string(), z.unknown()).nullish(),
  attendees: z
    .array(z.object({ name: z.string().optional().default(""), email: z.string().optional().default(""), phoneNumber: z.string().nullish() }))
    .optional()
    .default([]),
  bookingFieldsResponses: z.record(z.string(), z.unknown()).nullish(),
});

/** Status uit de API: een verplaatste boeking heeft een opvolger (rescheduledToUid). */
export function apiBookingStatus(status: string, rescheduledToUid: string | null | undefined): BookingStatus {
  if (rescheduledToUid) return "verplaatst";
  if (["cancelled", "rejected"].includes(status.toLowerCase())) return "geannuleerd";
  return "gepland";
}

/** Eén boeking uit de API-respons; null voor iets wat geen losse boeking is. */
export function parseApiBooking(json: unknown): BookingInput | null {
  const parsed = apiBookingSchema.safeParse(json);
  if (!parsed.success) return null;
  const b = parsed.data;
  const start = new Date(b.start);
  if (Number.isNaN(start.getTime())) return null;
  const end = b.end ? new Date(b.end) : null;
  const attendee = b.attendees[0];
  const responses = b.bookingFieldsResponses ?? {};
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  return {
    uid: b.uid,
    title: b.title,
    startAt: start.toISOString(),
    endAt: end && !Number.isNaN(end.getTime()) ? end.toISOString() : null,
    name: attendee?.name.trim() || text(responses.name),
    email: (attendee?.email || text(responses.email)).trim().toLowerCase(),
    phone: attendee?.phoneNumber || text(responses.attendeePhoneNumber) || null,
    notes: text(responses.notes) || text(b.description),
    meetingUrl: meetingLink(b.meetingUrl, b.metadata?.videoCallUrl, b.location),
    status: apiBookingStatus(b.status, b.rescheduledToUid),
    previousUid: b.rescheduledFromUid ?? null,
    raw: json,
  };
}

/** De lijst uit de API-respons { status, data: [...], pagination }. */
export function parseApiBookingList(json: unknown): { bookings: BookingInput[]; hasNextPage: boolean } {
  const body = json as { data?: unknown; pagination?: { hasNextPage?: unknown } } | null;
  const rows = Array.isArray(body?.data) ? body.data : [];
  return {
    bookings: rows.map(parseApiBooking).filter((b): b is BookingInput => b !== null),
    hasNextPage: body?.pagination?.hasNextPage === true,
  };
}

// ---------------------------------------------------------------------------
// Indeling op de pagina Afspraken
// ---------------------------------------------------------------------------

export type BookingGroup = "komend" | "geweest" | "geannuleerd";

/**
 * Komend: gepland en nog niet afgelopen. Geweest: gepland en afgelopen.
 * Geannuleerd: geannuleerd. Verplaatste boekingen tonen we niet apart, want
 * de nieuwe boeking staat er al.
 */
export function bookingGroup(b: { status: BookingStatus; start_at: string; end_at: string | null }, now: Date): BookingGroup | null {
  if (b.status === "geannuleerd") return "geannuleerd";
  if (b.status === "verplaatst") return null;
  const end = new Date(b.end_at ?? new Date(new Date(b.start_at).getTime() + 30 * 60_000).toISOString());
  return end.getTime() > now.getTime() ? "komend" : "geweest";
}

/** Valt de afspraak vandaag (Amsterdamse tijd)? */
export function isOnDay(startAt: string, day: string): boolean {
  return amsDate(new Date(startAt)) === day;
}
