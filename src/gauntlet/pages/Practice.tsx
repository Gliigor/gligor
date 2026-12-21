import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { RefreshCw, RotateCcw } from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { GameResult } from "../contract";
import { TARGET_SECONDS_MAX, TARGET_SECONDS_MIN } from "../contract";
import { useRoundFinish } from "../kit";
import { formatTime } from "../race";
import { registry } from "../registry";
import { BASE_PATH, GAME_NAME } from "../brand";
import { useGames } from "../useGames";
import { Clock } from "../ui/Clock";
import { Frame, Spinner } from "../ui/Frame";
import { GameErrorBoundary } from "../ui/GameErrorBoundary";

const randomSeed = () => Math.random().toString(36).slice(2, 8);

/**
 * Play one game on its own: /#/pepetle/play/<id>?seed=abc
 * Doubles as the dev harness for game authors (seed control, reduced-motion
 * toggle, a log of every onComplete/onProgress call).
 */
export default function Practice() {
  const { id = "" } = useParams();
  if (!registry[id]) return <Navigate to={BASE_PATH} replace />;
  return <PracticeGame key={id} id={id} />;
}

function PracticeGame({ id }: { id: string }) {
  const [params, setParams] = useSearchParams();
  const results = useLocation().state?.results;
  const seed = params.get("seed") || "";
  const systemReduced = useReducedMotion();
  const [reduced, setReduced] = useState<boolean | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [result, setResult] = useState<(GameResult & { ms: number }) | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const games = useGames(useMemo(() => [id], [id]));
  const mod = games.modules?.[id];
  const stage = useRef<HTMLDivElement>(null);
  const completed = useRef(false);
  const { finishedAt, complete } = useRoundFinish(`${seed}-${attempt}`, (r, at) => {
    const ms = Math.max(0, at - startedAt);
    setLog((l) => [...l, `onComplete(${JSON.stringify(r)}) after ${formatTime(ms)}`]);
    setResult({ ...r, ms });
  });

  useEffect(() => {
    if (!seed) setParams({ seed: randomSeed() }, { replace: true });
  }, [seed, setParams]);

  useEffect(() => {
    setStartedAt(Date.now());
    setResult(null);
    setLog([]);
    completed.current = false;
    stage.current?.focus({ preventScroll: true });
  }, [seed, attempt, mod]);

  if (!mod || !seed) return <Frame title="Practice">{<Spinner />}</Frame>;
  const t = mod.meta.targetSeconds;
  const badTarget = !(t >= TARGET_SECONDS_MIN && t <= TARGET_SECONDS_MAX);
  const motion = reduced ?? systemReduced;

  return (
    <Frame title={`Practice · ${mod.meta.title}`} right={<Clock key={`${seed}-${attempt}`} startedAt={startedAt} stoppedAt={finishedAt} penaltyMs={0} className={result ? "invisible" : "text-gx-muted"} />}>
      <div className="flex flex-col gap-3 pt-4">
        <section ref={stage} tabIndex={-1} className="gx-card relative px-3 pt-4 pb-5 outline-none sm:px-5" aria-label={mod.meta.title}>
          <header className="mb-4 text-center">
            <p className="gx-eyebrow">Practice</p>
            <h1 className="mt-1 text-2xl">
              <span aria-hidden className="mr-1.5">
                {mod.meta.icon}
              </span>
              {mod.meta.title}
            </h1>
            <p className="mt-1 text-sm text-gx-muted">{mod.meta.howTo}</p>
          </header>
          {result ? (
            <div className="py-8 text-center" role="status">
              <p className={`font-gx-display text-3xl italic ${result.success ? "text-gx-good" : "text-gx-bad"}`}>
                {result.success ? "Solved" : "Missed"}
              </p>
              <p className="mt-2 font-gx-mono text-2xl tabular-nums">{formatTime(result.ms)}</p>
              <p className="text-sm text-gx-muted">target ~{t}s</p>
              {result.detail && <p className="mt-2 text-sm text-gx-muted">{result.detail}</p>}
            </div>
          ) : (
            <GameErrorBoundary key={`${seed}-${attempt}`} onCrash={() => setLog((l) => [...l, "crashed (see console)"])}>
              <mod.Component
                key={`${seed}-${attempt}`}
                seed={seed}
                reducedMotion={motion}
                onProgress={(f) => setLog((l) => [...l.slice(-20), `onProgress(${f.toFixed(2)})`])}
                onComplete={(r, revealMs) => {
                  if (completed.current) setLog((l) => [...l, "⚠ onComplete called more than once"]);
                  else complete(r, revealMs);
                  completed.current = true;
                }}
              />
            </GameErrorBoundary>
          )}
        </section>

        <div className="flex flex-wrap justify-center gap-2">
          {results && (
            <Link to={results} replace className="gx-btn gx-btn-ghost">
              Back to results
            </Link>
          )}
          <button className="gx-btn gx-btn-primary" onClick={() => setParams({ seed: randomSeed() })}>
            <RefreshCw size={16} aria-hidden /> New puzzle
          </button>
          <button className="gx-btn gx-btn-ghost" onClick={() => setAttempt((a) => a + 1)}>
            <RotateCcw size={16} aria-hidden /> Same puzzle again
          </button>
        </div>

        <details className="gx-card px-4 py-3 text-sm">
          <summary className="cursor-pointer text-gx-muted">Developer panel</summary>
          <div className="mt-3 grid gap-3">
            <label className="flex items-center gap-2">
              <span className="w-28 text-gx-muted">Seed</span>
              <input
                className="gx-input !py-1.5 font-gx-mono"
                defaultValue={seed}
                key={seed}
                onKeyDown={(e) => {
                  if (e.key === "Enter") setParams({ seed: (e.target as HTMLInputElement).value || randomSeed() });
                }}
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="w-28 text-gx-muted">Reduced motion</span>
              <input type="checkbox" checked={motion} onChange={(e) => setReduced(e.target.checked)} />
            </label>
            <p className="text-gx-muted">
              id <code>{mod.meta.id}</code> · target {t}s{" "}
              {badTarget && <b className="text-gx-bad">(outside {TARGET_SECONDS_MIN}-{TARGET_SECONDS_MAX}s)</b>}
              {mod.meta.id !== id && <b className="text-gx-bad"> · meta.id doesn't match the registry key</b>}
            </p>
            <pre className="max-h-40 overflow-auto rounded-lg bg-gx-bg/70 p-2 font-gx-mono text-xs text-gx-muted">
              {log.length ? log.join("\n") : "No calls yet."}
            </pre>
          </div>
        </details>
        <Link to={BASE_PATH} className="mx-auto text-sm text-gx-muted underline underline-offset-4">
          Back to {GAME_NAME}
        </Link>
      </div>
    </Frame>
  );
}
