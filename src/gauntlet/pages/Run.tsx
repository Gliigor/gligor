import { useEffect, useRef, useState } from "react";
import { SkipForward } from "lucide-react";
import type { GameModule, GameResult } from "../contract";
import { SKIP_AFTER_MS, SKIP_PENALTY_MS, adjustOf } from "../contract";
import { roundSeed } from "../plan";
import { ActiveRun, Outcome, Split, adjOf, formatAdj, formatTime, penaltyOf } from "../race";
import type { Peer } from "../live";
import { Clock } from "../ui/Clock";
import { Progress } from "../ui/Progress";
import { GameErrorBoundary } from "../ui/GameErrorBoundary";

const OUTCOME_LABEL: Record<Outcome, string> = { solved: "Solved", failed: "Missed", skipped: "Skipped" };

/** Seconds until skipping unlocks this round (0 once it's open). */
function useSkipWait(roundStartedAt: number) {
  const [now, setNow] = useState(Date.now());
  const left = Math.max(0, Math.ceil((roundStartedAt + SKIP_AFTER_MS - now) / 1000));
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setNow(Date.now()), 250);
    return () => clearTimeout(t);
  }, [left, now]);
  return left;
}

export function RunView({
  code,
  plan,
  modules,
  run,
  peers,
  reducedMotion,
  onRoundEnd,
  onProgress,
}: {
  code: string;
  plan: string[];
  modules: Record<string, GameModule>;
  run: ActiveRun;
  peers: Peer[];
  reducedMotion: boolean;
  onRoundEnd: (outcome: Outcome, detail: string | undefined, adj: number) => void;
  onProgress?: (f: number) => void;
}) {
  const index = run.splits.length;
  const id = plan[index];
  const mod = modules[id];
  const stage = useRef<HTMLDivElement>(null);
  const [flash, setFlash] = useState<Split | null>(null);
  const ended = useRef(-1);

  useEffect(() => {
    stage.current?.focus({ preventScroll: true });
    const last = run.splits[index - 1];
    if (!last) return;
    setFlash(last);
    const t = setTimeout(() => setFlash(null), 1800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const end = (outcome: Outcome, detail: string | undefined, adj: number) => {
    if (ended.current === index) return;
    ended.current = index;
    onRoundEnd(outcome, detail, adj);
  };
  const complete = (r: GameResult) => end(r.success ? "solved" : "failed", r.detail, adjustOf(r));
  const skipWait = useSkipWait(run.roundStartedAt);

  const penalty = penaltyOf(run.splits);
  const racing = peers.filter((p) => p.phase === "running" || p.phase === "done");

  return (
    <div className="flex flex-col gap-2 sm:gap-3">
      <div className="gx-card flex flex-col gap-2 px-3 pt-4 pb-2 sm:gap-3 sm:px-4 sm:pt-5 sm:pb-3">
        <Progress
          total={plan.length}
          splits={run.splits}
          icons={plan.map((p) => modules[p]?.meta.icon ?? "?")}
          rivals={racing.map((p) => ({ name: p.name, round: p.phase === "done" ? plan.length - 1 : p.round }))}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 text-sm text-gx-muted">
            <span className="font-gx-mono text-gx-text">{index + 1}</span>/{plan.length}
            {penalty !== 0 && (
              <span className={`ml-2 ${penalty < 0 ? "text-gx-good" : "text-gx-bad"}`}>{formatAdj(penalty)}</span>
            )}
          </div>
          <Clock startedAt={run.startedAt} penaltyMs={penalty} className="text-2xl font-bold text-gx-text" />
          <button
            type="button"
            className="gx-btn gx-btn-ghost !px-3 !py-2 text-sm"
            onClick={() => end("skipped", undefined, SKIP_PENALTY_MS)}
            disabled={skipWait > 0}
            aria-label={
              skipWait > 0 ? `Skipping unlocks in ${skipWait} seconds` : `Skip this puzzle, adds ${SKIP_PENALTY_MS / 1000} seconds`
            }
          >
            <SkipForward size={16} aria-hidden />{" "}
            {skipWait > 0 ? (
              <span className="font-gx-mono tabular-nums">Skip in {skipWait}s</span>
            ) : (
              <>
                Skip <span className="text-gx-bad">+{SKIP_PENALTY_MS / 1000}s</span>
              </>
            )}
          </button>
        </div>
        {racing.length > 0 && (
          <p className="truncate text-xs text-gx-muted" aria-live="off">
            {racing.map((p, i) => (
              <span key={p.pid}>
                {i > 0 && " · "}
                <b className="text-gx-accent">{p.name}</b>{" "}
                {p.phase === "done" ? "finished" : `on ${Math.min(p.round + 1, plan.length)}/${plan.length}`}
              </span>
            ))}
          </p>
        )}
      </div>

      <section
        ref={stage}
        tabIndex={-1}
        className="gx-card relative px-2 pt-3 pb-3 outline-none sm:px-5 sm:pt-4 sm:pb-5"
        aria-label={mod ? mod.meta.title : "Puzzle"}
      >
        {flash && (
          <div
            key={index}
            className={`gx-chip-in absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${
              flash.outcome === "solved" ? "bg-gx-good text-gx-bg" : "bg-gx-surface-2 text-gx-bad"
            }`}
            role="status"
          >
            {OUTCOME_LABEL[flash.outcome]} · {formatTime(flash.ms)}
            {adjOf(flash) !== 0 && ` · ${formatAdj(adjOf(flash))}`}
          </div>
        )}
        {mod ? (
          <>
            <header className="mb-2 text-center sm:mb-4">
              <h2 className="text-lg sm:text-xl">
                <span aria-hidden className="mr-1.5">
                  {mod.meta.icon}
                </span>
                {mod.meta.title}
              </h2>
              <p className="mt-0.5 text-xs text-gx-muted sm:text-sm">{mod.meta.howTo}</p>
            </header>
            <GameErrorBoundary key={index} onCrash={() => end("skipped", "Puzzle crashed", 0)}>
              <mod.Component
                key={`${code}:${index}`}
                seed={roundSeed(code, index, id)}
                onComplete={complete}
                onProgress={onProgress}
                reducedMotion={reducedMotion}
              />
            </GameErrorBoundary>
          </>
        ) : (
          <p className="py-10 text-center text-gx-muted">Missing puzzle "{id}".</p>
        )}
      </section>
    </div>
  );
}

export function Countdown({ onDone, from }: { onDone: () => void; from?: string }) {
  const [n, setN] = useState(3);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (n === 0) {
      done.current();
      return;
    }
    const t = setTimeout(() => setN((x) => x - 1), 800);
    return () => clearTimeout(t);
  }, [n]);
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-24" role="status" aria-live="assertive">
      {from && <p className="text-gx-muted">{from} started the race</p>}
      <span key={n} className="gx-count font-gx-display text-8xl italic text-gx-accent">
        {n || "Go"}
      </span>
    </div>
  );
}
