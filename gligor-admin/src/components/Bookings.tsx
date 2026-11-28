import Link from "next/link";
import { Video } from "lucide-react";
import { BOOKING_STATUS_LABEL, type BookingStatus } from "@/lib/domain/bookings";
import { Pill, type Tone } from "./ui";
import { MeetingGuide } from "./MeetingGuide";

const day = new Intl.DateTimeFormat("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Amsterdam" });
const time = new Intl.DateTimeFormat("nl-NL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" });

export const bookingDay = (iso: string) => day.format(new Date(iso));
/** 24-uurs tijd, bijv. 18:00 of 18:00–18:30. */
export const bookingTime = (start: string, end?: string | null) =>
  end ? `${time.format(new Date(start))}–${time.format(new Date(end))}` : time.format(new Date(start));

const STATUS_TONE: Record<BookingStatus, Tone> = { gepland: "green", verplaatst: "grey", geannuleerd: "red" };

export function BookingStatusPill({ status }: { status: BookingStatus }) {
  return <Pill tone={STATUS_TONE[status]}>{BOOKING_STATUS_LABEL[status]}</Pill>;
}

export interface BookingItem {
  id: string;
  client_id: string | null;
  start_at: string;
  end_at: string | null;
  name: string;
  email: string;
  notes: string;
  meeting_url: string | null;
  status: BookingStatus;
  title: string;
  company?: string | null;
}

/** Deelnemen-knop: alleen bij een vergaderlink en een geplande afspraak. */
export function JoinButton({ b, primary = false }: { b: BookingItem; primary?: boolean }) {
  if (!b.meeting_url || b.status !== "gepland") return null;
  return (
    <a href={b.meeting_url} target="_blank" rel="noreferrer" className={`btn btn-sm ${primary ? "btn-primary" : ""}`}>
      <Video className="size-3.5" /> Deelnemen
    </a>
  );
}

/**
 * Lijst met afspraken: datum, tijd, naam, bedrijf en opmerking. Klikken opent de
 * klantpagina (als de afspraak aan een klant hangt).
 */
export function BookingList({
  items,
  showDate = true,
  showStatus = false,
  joinPrimary = false,
  guide,
}: {
  items: BookingItem[];
  showDate?: boolean;
  showStatus?: boolean;
  joinPrimary?: boolean;
  /** Toon de gespreksleidraad, met per klant de antwoorden op de bedankmail. */
  guide?: Record<string, { text: string; at: string }[]>;
}) {
  return (
    <ul>
      {items.map((b) => {
        const main = (
          <>
            <div className="num w-28 shrink-0 text-[13px]">
              {showDate && <div className="text-muted">{bookingDay(b.start_at)}</div>}
              <div className="font-medium">{bookingTime(b.start_at, b.end_at)}</div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate font-medium">{b.name || b.email || "Onbekend"}</span>
                {b.company && b.company !== b.name && <span className="truncate text-[13px] text-muted">· {b.company}</span>}
                {showStatus && <BookingStatusPill status={b.status} />}
              </div>
              <div className="truncate text-[13px] text-muted">{b.notes || b.title}</div>
            </div>
          </>
        );
        return (
          <li key={b.id} className="border-b border-line/70 px-4 py-3 transition-colors last:border-b-0 hover:bg-tile-hover">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {b.client_id ? (
                <Link href={`/klanten/${b.client_id}`} className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                  {main}
                </Link>
              ) : (
                <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">{main}</div>
              )}
              <JoinButton b={b} primary={joinPrimary} />
            </div>
            {guide && <MeetingGuide clientId={b.client_id} answers={(b.client_id && guide[b.client_id]) || []} label={b.id} />}
          </li>
        );
      })}
    </ul>
  );
}
