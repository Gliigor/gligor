import { useEffect, useRef, useState } from "react";
import { ArrowRight, SkipForward } from "lucide-react";
import type { GameModule, GameProps } from "../contract";
import { SKIP_AFTER_MS, SKIP_PENALTY_MS } from "../contract";
import { roundSeed } from "../plan";
import { ActiveRun, Outcome, Split, adjOf, clockOf, formatTime } from "../race";
import type { Peer } from "../live";
import { Progress } from "../ui/Progress";
import { GameErrorBoundary } from "../ui/GameErrorBoundary";

const OUTCOME_LABEL: Record<Outcome, string> = { solved: "Solved", failed: "Missed", skipped: "Skipped" };

/** Re-renders a few times a second while `on`. */
function useNow(on = true, every = 100) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [on, every]);
  return now;
}

/** "+10s" / "−15s" / "±0s" */
const adjText = (ms: number) => (ms < 0 ? `−${Math.round(-ms / 1000)}s` : ms > 0 ? `+${Math.round(ms / 1000)}s` : "±0s");

export function RunView({
  code,
  plan,
  modules,
  run,
  finishedAt,
  onComplete,
  peers,
  reducedMotion,
  onRoundEnd,
  onNextRound,
  onProgress,
}: {
  code: string;
  plan: string[];
  modules: Record<string, GameModule>;
  run: ActiveRun;
  finishedAt: number | null;
  onComplete: GameProps["onComplete"];
  peers: Peer[];
  reducedMotion: boolean;
  onRoundEnd: (outcome: Outcome, detail: string | undefined, adj: number) => void;
  /** Called when the 3-2-1 after a break is over: starts the next puzzle's clock. */
  onNextRound: () => void;
  onProgress?: (f: number) => void;
}) {
  const index = run.splits.length;
  const id = plan[index];
  const mod = modules[id];
  const playing = run.stage !== "break";
  const stage = useRef<HTMLDivElement>(null);
  const ended = useRef(-1);
  const ticking = useNow(playing && finishedAt === null);
  const now = finishedAt ?? ticking;
  const [counting, setCounting] = useState(false);

  useEffect(() => {
    setCounting(false);
    if (playing) stage.current?.focus({ preventScroll: true });
  }, [index, playing]);

  const end = (action: () => void) => {
    if (ended.current === index) return;
    ended.current = index;
    action();
  };

  const roundMs = playing ? Math.max(0, now - run.roundStartedAt) : 0;
  const skipWait = playing ? Math.max(0, Math.ceil((SKIP_AFTER_MS - roundMs) / 1000)) : 0;
  const total = clockOf(run, now);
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
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.18em] text-gx-muted">Game</p>
            <p className="font-gx-mono text-lg font-bold text-gx-text">
              {Math.min(index + 1, plan.length)}
              <span className="text-gx-muted">/{plan.length}</span>
            </p>
          </div>
          <div className="text-center">
            <p className="text-[10px] uppercase tracking-[0.18em] text-gx-muted">This game</p>
            <p className="font-gx-mono text-2xl font-bold tabular-nums text-gx-accent" role="timer" aria-label="Time on this game">
              {formatTime(roundMs)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-[0.18em] text-gx-muted">Total</p>
            <p className="font-gx-mono text-lg font-bold tabular-nums text-gx-text" role="timer" aria-label="Total time">
              {formatTime(total)}
            </p>
          </div>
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

      {!playing ? (
        counting ? (
          <section className="gx-card">
            <Countdown label={mod ? `${mod.meta.icon} ${mod.meta.title}` : undefined} onDone={onNextRound} />
          </section>
        ) : (
          <Break last={run.splits[index - 1]} next={mod} lastMod={modules[run.splits[index - 1]?.id]} totalMs={total} onGo={() => setCounting(true)} />
        )
      ) : (
        <section
          ref={stage}
          tabIndex={-1}
          className="gx-card relative px-2 pt-3 pb-3 outline-none sm:px-5 sm:pt-4 sm:pb-5"
          aria-label={mod ? mod.meta.title : "Puzzle"}
        >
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
              <GameErrorBoundary key={index} onCrash={() => end(() => onRoundEnd("skipped", "Puzzle crashed", 0))}>
                <mod.Component
                  key={`${code}:${index}`}
                  seed={roundSeed(code, index, id)}
                  onComplete={(r, revealMs) => end(() => onComplete(r, revealMs))}
                  onProgress={onProgress}
                  reducedMotion={reducedMotion}
                />
              </GameErrorBoundary>
              <div className="mt-3 flex justify-center">
                <button
                  type="button"
                  className="gx-btn gx-btn-ghost !px-3 !py-1.5 text-xs"
                  onClick={() => end(() => onRoundEnd("skipped", undefined, SKIP_PENALTY_MS))}
                  disabled={skipWait > 0 || finishedAt !== null}
                  aria-label={
                    skipWait > 0 ? `Skipping unlocks in ${skipWait} seconds` : `Skip this puzzle, adds ${SKIP_PENALTY_MS / 1000} seconds`
                  }
                >
                  <SkipForward size={14} aria-hidden />{" "}
                  {skipWait > 0 ? (
                    <span className="font-gx-mono tabular-nums">Skip in {skipWait}s</span>
                  ) : (
                    <>
                      Skip <span className="text-gx-bad">+{SKIP_PENALTY_MS / 1000}s</span>
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <p className="py-10 text-center text-gx-muted">Missing puzzle "{id}".</p>
          )}
        </section>
      )}
    </div>
  );
}

/** The pause between two games: how the last one went, and what's next. The clock is stopped here. */
function Break({
  last,
  lastMod,
  next,
  totalMs,
  onGo,
}: {
  last?: Split;
  lastMod?: GameModule;
  next?: GameModule;
  totalMs: number;
  onGo: () => void;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => btn.current?.focus({ preventScroll: true }), []);
  const adj = last ? adjOf(last) : 0;
  const tone = !last ? "" : last.outcome !== "solved" ? "text-gx-bad" : adj < 0 ? "text-gx-good" : adj > 0 ? "text-gx-bad" : "text-gx-text";
  return (
    <section className="gx-card gx-break px-5 py-6 text-center" aria-live="polite">
      {last && (
        <>
          <p className="gx-eyebrow">
            {lastMod ? `${lastMod.meta.icon} ${lastMod.meta.title}` : "Last game"} · {OUTCOME_LABEL[last.outcome]}
          </p>
          <div className="mt-3 flex items-end justify-center gap-6">
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-gx-muted">Time</p>
              <p className="font-gx-mono text-3xl font-bold tabular-nums text-gx-text">{formatTime(last.ms)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-gx-muted">{adj < 0 ? "Bonus" : adj > 0 ? "Penalty" : "Bonus"}</p>
              <p className={`gx-adj-pop font-gx-mono text-5xl font-bold tabular-nums ${tone}`}>{adjText(adj)}</p>
            </div>
          </div>
          {last.detail && <p className="mt-2 text-sm text-gx-muted">{last.detail}</p>}
          <p className="mt-3 text-sm text-gx-muted">
            Total so far <b className="font-gx-mono text-gx-text">{formatTime(totalMs)}</b> · clock paused
          </p>
        </>
      )}
      {next && (
        <div className="mt-5 rounded-2xl border border-gx-line bg-gx-bg/40 px-4 py-3">
          <p className="text-[10px] uppercase tracking-[0.18em] text-gx-muted">Up next</p>
          <p className="mt-1 text-xl">
            <span aria-hidden className="mr-1.5">
              {next.meta.icon}
            </span>
            {next.meta.title}
          </p>
          <p className="mt-0.5 text-xs text-gx-muted">{next.meta.howTo}</p>
        </div>
      )}
      <button ref={btn} type="button" className="gx-btn gx-btn-primary mt-5 w-full !py-3 text-base" onClick={onGo}>
        Next game <ArrowRight size={18} aria-hidden />
      </button>
    </section>
  );
}

export function Countdown({ onDone, from, label }: { onDone: () => void; from?: string; label?: string }) {
  const [n, setN] = useState(3);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (n === 0) {
      const t = setTimeout(() => done.current(), 450);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setN((x) => x - 1), 800);
    return () => clearTimeout(t);
  }, [n]);
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-20" role="status" aria-live="assertive">
      {from && <p className="text-gx-muted">{from} started the race</p>}
      {label && <p className="text-lg text-gx-muted">{label}</p>}
      <span key={n} className="gx-count font-gx-display text-8xl italic text-gx-accent">
        {n || "Start!"}
      </span>
    </div>
  );
}
