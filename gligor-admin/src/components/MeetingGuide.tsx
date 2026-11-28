import { ChevronDown } from "lucide-react";
import { GESPREKSLEIDRAAD, GESPREKSTIPS, VOORBEREIDINGSVRAGEN } from "@/lib/content/kennismaking";
import { stripQuoted } from "@/lib/domain/tickets";
import { formatDateTime } from "@/lib/format";
import { ActionForm, Submit } from "./forms";
import { addNoteAction } from "@/app/actions";

/**
 * Uitklapbare gespreksleidraad bij een afspraak (alleen voor mij zichtbaar),
 * met een notitieveld dat in het logboek van de klant opslaat. Antwoordde de
 * klant op de bedankmail, dan staan die antwoorden bovenaan.
 */
export function MeetingGuide({
  clientId,
  answers,
  label,
}: {
  clientId: string | null;
  answers: { text: string; at: string }[];
  label: string;
}) {
  return (
    <details className="guide group mt-2 rounded-md border border-line bg-bg/40">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-[13px] font-medium select-none">
        <span>
          Gespreksleidraad
          {answers.length > 0 && <span className="ml-2 text-xs font-normal text-accent">antwoorden van de klant</span>}
        </span>
        <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid gap-4 border-t border-line px-3 py-3 text-[13px] lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <section>
            <h3 className="label mb-1.5">Voorbereiding van de klant</h3>
            {answers.length ? (
              answers.map((a, i) => (
                <div key={i} className="mb-2 rounded-md border border-accent/30 bg-tile p-2.5">
                  <div className="mb-1 text-xs text-muted">Antwoord per mail · {formatDateTime(a.at)}</div>
                  <p className="whitespace-pre-line">{stripQuoted(a.text) || a.text}</p>
                </div>
              ))
            ) : (
              <p className="text-muted">Nog geen antwoord op de bedankmail. De vragen waren:</p>
            )}
            {!answers.length && (
              <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-muted">
                {VOORBEREIDINGSVRAGEN.map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </ol>
            )}
          </section>
          <ol className="space-y-3">
            {GESPREKSLEIDRAAD.map((s, i) => (
              <li key={s.titel}>
                <div className="font-medium">
                  {i + 1}. {s.titel}
                  {s.tijd && <span className="num ml-2 text-xs font-normal text-muted">{s.tijd}</span>}
                </div>
                <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-muted">
                  {s.punten.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <section>
            <h3 className="label mb-1.5">Gesprekstips</h3>
            <ul className="list-disc space-y-0.5 pl-5 text-muted">
              {GESPREKSTIPS.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
        </div>
        {clientId ? (
          <ActionForm action={addNoteAction} className="flex flex-col gap-2" resetOnSuccess>
            <input type="hidden" name="client_id" value={clientId} />
            <input type="hidden" name="type" value="gesprek" />
            <label className="label" htmlFor={`guide-note-${label}`}>
              Notities tijdens het gesprek
            </label>
            <textarea
              id={`guide-note-${label}`}
              name="summary"
              rows={8}
              required
              placeholder="Wat vertelde de klant? Waar zit de meeste tijd? Wat is de vervolgstap?"
              className="w-full"
            />
            <textarea name="agreed_actions" rows={2} placeholder="Afgesproken acties (optioneel, één per regel)" className="w-full" aria-label="Afgesproken acties" />
            <div className="flex justify-end">
              <Submit className="btn btn-primary btn-sm" pendingLabel="Opslaan…">
                Opslaan in logboek
              </Submit>
            </div>
          </ActionForm>
        ) : (
          <p className="text-muted">Deze afspraak hangt nog niet aan een klant, dus notities kunnen nog niet in een logboek.</p>
        )}
      </div>
    </details>
  );
}
