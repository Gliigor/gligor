import { RefreshCw } from "lucide-react";
import { asAdmin } from "@/lib/auth";
import { calApiKey, listBookings } from "@/lib/services/bookings";
import { preparationAnswers } from "@/lib/services/kennismaking";
import { bookingGroup, type BookingGroup } from "@/lib/domain/bookings";
import { formatDateTime } from "@/lib/format";
import { Empty, PageHeader } from "@/components/ui";
import { BookingList, type BookingItem } from "@/components/Bookings";
import { ActionForm, Submit } from "@/components/forms";
import { syncCalAction } from "@/app/actions";

export const metadata = { title: "Afspraken" };

const SECTIONS: { key: BookingGroup; label: string; empty: string }[] = [
  { key: "komend", label: "Komend", empty: "Geen komende afspraken." },
  { key: "geweest", label: "Geweest", empty: "Nog geen afspraken geweest." },
  { key: "geannuleerd", label: "Geannuleerd", empty: "Niets geannuleerd." },
];

export default async function AfsprakenPage() {
  const now = new Date();
  const { rows, lastSync, answers } = await asAdmin(async (q) => {
    const rows = await listBookings(q);
    // Antwoorden op de bedankmail, voor de gespreksleidraad bij komende afspraken.
    const upcoming = [...new Set(rows.filter((r) => bookingGroup(r, now) === "komend" && r.client_id).map((r) => r.client_id!))];
    const answers: Record<string, { text: string; at: string }[]> = {};
    for (const id of upcoming) answers[id] = await preparationAnswers(q, id);
    return {
      rows,
      answers,
      lastSync: (await q<{ value: string }>("select value #>> '{}' as value from settings where key = 'cal_last_sync'"))[0]?.value ?? null,
    };
  });
  const groups: Record<BookingGroup, BookingItem[]> = { komend: [], geweest: [], geannuleerd: [] };
  for (const r of rows) {
    const g = bookingGroup(r, now);
    if (g) groups[g].push(r);
  }
  // Komend: eerstvolgende bovenaan. Geweest en geannuleerd: meest recente bovenaan.
  groups.komend.sort((a, b) => a.start_at.localeCompare(b.start_at));
  const canSync = Boolean(calApiKey());

  return (
    <>
      <PageHeader
        title="Afspraken"
        subtitle={`${groups.komend.length} komend · uit Cal.com`}
        actions={
          canSync ? (
            <ActionForm action={syncCalAction} className="flex flex-col items-end">
              <Submit className="btn" pendingLabel="Synchroniseren…">
                <RefreshCw className="size-4" /> Synchroniseren met Cal.com
              </Submit>
              <span className="mt-1 text-[11px] text-muted">Laatst: {lastSync ? formatDateTime(lastSync) : "nog niet"}</span>
            </ActionForm>
          ) : null
        }
      />
      <div className="space-y-4">
        {SECTIONS.map((s) => (
          <section key={s.key} className="tile">
            <h2 className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <span className="label">{s.label}</span>
              <span className="num text-xs text-muted">{groups[s.key].length}</span>
            </h2>
            {groups[s.key].length ? (
              <BookingList items={groups[s.key]} joinPrimary={s.key === "komend"} guide={s.key === "komend" ? answers : undefined} />
            ) : (
              <div className="p-4">
                <Empty>{s.empty}</Empty>
              </div>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
