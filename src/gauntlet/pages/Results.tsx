import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Copy, RotateCcw, Share2, Trophy } from "lucide-react";
import { toast } from "sonner";
import type { GameModule } from "../contract";
import {
  RunResult,
  Rival,
  rivalKey,
  adjOf,
  formatAdj,
  splitEmoji,
  dayLabel,
  formatFinish,
  formatTime,
  indexOf,
  penaltyOf,
  raceLink,
  rawOf,
  runNumber,
  shareText,
  standings,
  storage,
  totalOf,
} from "../race";
import { BASE_PATH, GAME_NAME } from "../brand";
import { roundSeed } from "../plan";
import { RaceReplay } from "../ui/RaceReplay";

const OUTCOME_TEXT = { solved: "Solved", failed: "Missed", skipped: "Skipped" } as const;

async function shareOrCopy(text: string) {
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title: GAME_NAME, text });
      return;
    } catch {
      /* cancelled or unsupported: copy instead */
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied");
  } catch {
    toast(text);
  }
}

export function Results({
  me,
  rivals,
  modules,
  waiting = [],
  onReplay,
}: {
  onReplay: () => void;
  me: RunResult;
  rivals: Rival[];
  modules: Record<string, GameModule>;
  /** Live friends still running. */
  waiting?: { name: string; round: number; pid: string }[];
}) {
  const board = useMemo(() => standings(me, rivals), [me, rivals]);
  const [vsId, setVsId] = useState<string | null>(null);
  const vs = rivals.find((r) => rivalKey(r) === vsId) ?? [...rivals].sort((a, b) => totalOf(a.splits) - totalOf(b.splits))[0];
  const label = (r: Rival) => {
    const same = rivals.filter((other) => other.name === r.name);
    return r !== me && same.length > 1 ? `${r.name} · ${same.indexOf(r) + 1}` : r.name;
  };
  const link = raceLink(me.code, me.plan, me);
  const best = storage.best(me.code);
  const total = totalOf(me.splits);
  const pen = penaltyOf(me.splits);
  const leading = total === board[0].ms;
  const tied = board[1]?.rank === 1;
  const finishTime = rivals.length ? formatFinish : formatTime;

  return (
    <div className="flex flex-col gap-4">
      <section className="gx-card px-5 py-6 text-center">
        <p className="gx-eyebrow">
          {GAME_NAME} #{runNumber(me.code)} · {dayLabel(indexOf(me.code), { weekday: "short", day: "numeric", month: "short" })} · finished
        </p>
        <p className="mt-2 font-gx-mono text-4xl font-bold tabular-nums text-gx-text sm:text-5xl">{finishTime(total)}</p>
        <p className="mt-2 text-sm text-gx-muted">
          {formatTime(rawOf(me.splits))} puzzling
          {pen !== 0 && (
            <>
              {" "}
              <span className={pen < 0 ? "text-gx-good" : "text-gx-bad"}>
                {formatAdj(pen)} {pen < 0 ? "in bonuses" : "in penalties"}
              </span>
            </>
          )}
        </p>
        {best && best.plays > 1 && (
          <p className="mt-1 text-xs text-gx-muted">
            {best.ms < total ? `Your best on this day: ${formatTime(best.ms)}` : "New personal best for this day"}
          </p>
        )}
        <p className="mt-3 text-2xl tracking-[0.2em]" aria-label="Round results">
          {me.splits.map(splitEmoji).join("")}
        </p>
        {rivals.length > 0 && (
          <p className={`mt-3 font-gx-display text-xl italic ${leading ? "text-gx-accent" : "text-gx-text"}`}>
            {leading
              ? tied ? "Tied for first!" : waiting.length ? "You're in first!" : "You win the race!"
              : `${tied ? "The leaders are ahead" : label(board[0].r) + " leads"} by ${formatFinish(total - board[0].ms)}`}
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button className="gx-btn gx-btn-primary" onClick={() => shareOrCopy(shareText(me, link))}>
            <Share2 size={16} aria-hidden /> Challenge a friend
          </button>
          <button
            className="gx-btn gx-btn-ghost"
            onClick={() =>
              navigator.clipboard?.writeText(link).then(
                () => toast.success("Result link copied"),
                () => toast(link),
              )
            }
          >
            <Copy size={16} aria-hidden /> Copy link
          </button>
        </div>
        <p className="mt-2 text-xs text-gx-muted">Your friend gets the same puzzles, and sees your time when they finish.</p>
      </section>

      {(rivals.length > 0 || waiting.length > 0) && (
        <section className="gx-card px-4 py-4">
          <h3 className="mb-3 flex items-center gap-2 text-lg">
            <Trophy size={18} className="text-gx-accent" aria-hidden /> Standings
          </h3>
          <ol className="flex flex-col gap-1.5">
            {board.map(({ r, you, ms, rank }) => (
              <li
                key={you ? "self" : rivalKey(r)}
                className={`flex items-center justify-between rounded-xl px-3 py-2 ${you ? "bg-gx-water/10 ring-1 ring-gx-water/40" : "bg-gx-bg/40"}`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="w-5 font-gx-mono text-gx-muted">{rank}</span>
                  <span className="truncate font-semibold">{label(r)}</span>
                  {you && <span className="text-xs text-gx-water">you</span>}
                </span>
                <span className="ml-2 shrink-0 text-right font-gx-mono tabular-nums">
                  {finishTime(ms)}
                  {penaltyOf(r.splits) !== 0 && (
                    <span className={`block text-xs sm:ml-2 sm:inline ${penaltyOf(r.splits) < 0 ? "text-gx-good" : "text-gx-bad"}`}>
                      {formatAdj(penaltyOf(r.splits))}
                    </span>
                  )}
                </span>
              </li>
            ))}
            {waiting.map((w) => (
              <li key={`waiting:${w.pid}`} className="flex items-center justify-between rounded-xl bg-gx-bg/40 px-3 py-2 text-gx-muted">
                <span className="pl-7">{w.name}</span>
                <span className="text-sm">
                  still racing · {w.round + 1}/{me.plan.length}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="gx-card px-4 py-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg">Splits</h3>
          {rivals.length > 1 && (
            <div className="flex flex-wrap gap-1">
              {rivals.map((r) => (
                <button
                  key={rivalKey(r)}
                  onClick={() => setVsId(rivalKey(r))}
                  aria-pressed={vs === r}
                  className={`rounded-full px-3 py-2 text-xs ${vs === r ? "bg-gx-accent text-gx-bg" : "bg-gx-bg/50 text-gx-muted"}`}
                >
                  vs {label(r)}
                </button>
              ))}
            </div>
          )}
        </div>
        {vs && <RaceReplay key={rivalKey(vs)} mine={me.splits} theirs={vs.splits} name={label(vs)} modules={modules} />}
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-gx-muted">
            <tr>
              <th className="pb-2 font-semibold">Puzzle</th>
              <th className="pb-2 text-right font-semibold">You</th>
              {vs && <th className="max-w-24 break-words pb-2 text-right font-semibold">{label(vs)}</th>}
            </tr>
          </thead>
          <tbody>
            {me.splits.map((s, i) => {
              const m = modules[s.id]?.meta;
              const o = vs?.splits[i];
              const mine = s.ms + adjOf(s);
              const theirs = o ? o.ms + adjOf(o) : null;
              return (
                <tr key={i} className="border-t border-gx-line/60">
                  <td className="py-2 pr-2">
                    <span aria-hidden className="mr-1.5">
                      {m?.icon ?? "•"}
                    </span>
                    {m?.title ?? s.id}
                    {s.detail && <span className="block text-xs text-gx-muted">{s.detail}</span>}
                    {m && s.outcome !== "solved" && (
                      <Link
                        to={`${BASE_PATH}/play/${s.id}?seed=${encodeURIComponent(roundSeed(me.code, i, s.id))}`}
                        state={{ results: `${BASE_PATH}/race/${me.code}?g=${me.plan.join(".")}` }}
                        className="mt-1 flex w-fit items-center gap-1 rounded-full border border-gx-water/40 px-3 py-2 text-xs font-semibold text-gx-water hover:bg-gx-water/10"
                        aria-label={`Retry ${m.title} in practice`}
                      >
                        <RotateCcw size={13} aria-hidden /> Retry
                      </Link>
                    )}
                  </td>
                  <td className="py-2 text-right align-top">
                    <span className={`font-gx-mono tabular-nums ${theirs !== null && mine < theirs ? "text-gx-good" : ""}`}>
                      {formatTime(s.ms)}
                    </span>
                    <span className={`block text-xs ${s.outcome === "solved" ? "text-gx-muted" : "text-gx-bad"}`}>
                      {OUTCOME_TEXT[s.outcome]}
                      {adjOf(s) !== 0 && (
                        <span className={adjOf(s) < 0 ? "text-gx-good" : "text-gx-bad"}> {formatAdj(adjOf(s))}</span>
                      )}
                    </span>
                  </td>
                  {vs && (
                    <td className="py-2 text-right align-top">
                      {o ? (
                        <>
                          <span className={`font-gx-mono tabular-nums ${theirs! < mine ? "text-gx-good" : ""}`}>{formatTime(o.ms)}</span>
                          <span className={`block text-xs ${o.outcome === "solved" ? "text-gx-muted" : "text-gx-bad"}`}>
                            {OUTCOME_TEXT[o.outcome]}
                            {adjOf(o) !== 0 && (
                              <span className={adjOf(o) < 0 ? "text-gx-good" : "text-gx-bad"}> {formatAdj(adjOf(o))}</span>
                            )}
                          </span>
                        </>
                      ) : (
                        "–"
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {me.splits.some((s) => s.outcome !== "solved") && (
          <p className="mt-2 text-xs text-gx-muted">Retry the same puzzle in practice. Your race time stays saved.</p>
        )}
      </section>

      <div className="flex flex-wrap justify-center gap-2">
        <Link to={BASE_PATH} className="gx-btn gx-btn-primary">
          Today & archive <ChevronRight size={16} aria-hidden />
        </Link>
        <button className="gx-btn gx-btn-ghost" onClick={onReplay}>
          <RotateCcw size={16} aria-hidden /> Play again
        </button>
      </div>
    </div>
  );
}
