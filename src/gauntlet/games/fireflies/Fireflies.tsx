import { useEffect, useMemo, useRef, useState } from "react";
import type { GameProps } from "../../contract";
import { useCompleteOnce, useGameKeys } from "../../kit";
import {
  GAP_MS,
  LEAD_IN_MS,
  LIT_MS,
  MAX_MISTAKES,
  MISTAKE_PAUSE_MS,
  ROUNDS,
  ROUND_LENGTHS,
  ROUND_PAUSE_MS,
  colOf,
  generateSequence,
  initialState,
  moveCursor,
  press,
  progress,
  roundSteps,
  rowOf,
} from "./logic";
import "./fireflies.css";

type Phase = "watch" | "input" | "between" | "wrong" | "won" | "lost";
type CellState = "idle" | "lit" | "echo" | "bad" | "hint";

function Glow({ state }: { state: CellState }) {
  return (
    <svg viewBox="0 0 100 100" className="gx-fireflies-svg" aria-hidden="true">
      {state === "lit" && (
        <g className="gx-fireflies-rays">
          {Array.from({ length: 8 }, (_, k) => (
            <rect key={k} x="47" y={k % 2 ? 14 : 6} width="6" height={k % 2 ? 16 : 22} rx="3" transform={`rotate(${k * 45} 50 50)`} />
          ))}
        </g>
      )}
      {state === "hint" && <circle cx="50" cy="50" r="34" className="gx-fireflies-hintring" />}
      {state === "echo" && <circle cx="50" cy="50" r="30" className="gx-fireflies-ring" />}
      {state === "bad" ? (
        <g className="gx-fireflies-cross">
          <rect x="45" y="20" width="10" height="60" rx="5" transform="rotate(45 50 50)" />
          <rect x="45" y="20" width="10" height="60" rx="5" transform="rotate(-45 50 50)" />
        </g>
      ) : (
        <circle cx="50" cy="50" r={state === "idle" ? 7 : state === "lit" ? 17 : 13} className="gx-fireflies-body" />
      )}
    </svg>
  );
}

export default function Fireflies({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const sequence = useMemo(() => generateSequence(seed), [seed]);
  const [play, setPlay] = useState(initialState);
  const [phase, setPhase] = useState<Phase>("watch");
  const [lit, setLit] = useState<number | null>(null);
  const [echo, setEcho] = useState<{ cell: number; ok: boolean; n: number } | null>(null);
  const [hint, setHint] = useState<number | null>(null);
  const [cursor, setCursor] = useState(4);
  const [keyboard, setKeyboard] = useState(false);
  const complete = useCompleteOnce(onComplete);
  const taps = useRef(0);

  const steps = useMemo(() => roundSteps(sequence, play.round), [sequence, play.round]);

  useEffect(() => {
    if (phase !== "watch") return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    steps.forEach((cell, i) => {
      const at = LEAD_IN_MS + i * (LIT_MS + GAP_MS);
      timers.push(setTimeout(() => setLit(cell), at));
      timers.push(setTimeout(() => setLit(null), at + LIT_MS));
    });
    timers.push(setTimeout(() => setPhase("input"), LEAD_IN_MS + steps.length * (LIT_MS + GAP_MS) - GAP_MS));
    return () => {
      timers.forEach(clearTimeout);
      setLit(null);
    };
  }, [phase, steps]);

  useEffect(() => {
    if (phase !== "between" && phase !== "wrong") return;
    const t = setTimeout(() => {
      setHint(null);
      setEcho(null);
      setPhase("watch");
    }, phase === "wrong" ? MISTAKE_PAUSE_MS : ROUND_PAUSE_MS);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (!echo || !echo.ok) return;
    const t = setTimeout(() => setEcho((e) => (e?.n === echo.n ? null : e)), 280);
    return () => clearTimeout(t);
  }, [echo]);

  const tap = (cell: number) => {
    if (phase !== "input") return;
    const expected = steps[play.step];
    const { state, outcome } = press(sequence, play, cell);
    const ok = outcome !== "mistake" && outcome !== "lost";
    setPlay(state);
    setEcho({ cell, ok, n: ++taps.current });
    onProgress?.(progress(state));
    if (outcome === "round") setPhase("between");
    else if (outcome === "won") {
      setPhase("won");
      complete({ success: true }, reducedMotion ? 300 : 800);
    } else if (outcome === "mistake") {
      setHint(expected);
      setPhase("wrong");
    } else if (outcome === "lost") {
      setHint(expected);
      setPhase("lost");
      complete({ success: false, detail: `Three mistakes, in round ${play.round + 1} of ${ROUNDS}` }, 1300);
    }
  };

  const over = phase === "won" || phase === "lost";

  useGameKeys((e) => {
    const arrows: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[e.key]) {
      setKeyboard(true);
      setCursor((c) => moveCursor(c, ...arrows[e.key]));
      return true;
    }
    if (e.key === "Enter" || e.key === " ") {
      if (e.repeat) return true;
      setKeyboard(true);
      tap(cursor);
      return true;
    }
    if (/^[1-9]$/.test(e.key)) {
      if (e.repeat) return true;
      const cell = Number(e.key) - 1;
      setKeyboard(true);
      setCursor(cell);
      tap(cell);
      return true;
    }
  }, !over);

  const cellState = (i: number): CellState => {
    if (lit === i) return "lit";
    if (echo?.cell === i) return echo.ok ? "echo" : "bad";
    if (hint === i) return "hint";
    return "idle";
  };

  const status = {
    watch: `Watch ${steps.length} fireflies`,
    input: `Your turn: ${play.step} / ${steps.length}`,
    between: "Nice! One more this time",
    wrong: "Not that one. Watch again",
    won: "All rounds cleared!",
    lost: "Three mistakes",
  }[phase];

  return (
    <div
      className="gx-fireflies flex flex-col items-center gap-3 select-none"
      data-motion={reducedMotion ? "reduce" : "ok"}
      data-phase={phase}
    >
      <div className="gx-fireflies-bar" aria-hidden="true">
        <div className="flex items-center gap-[6px]">
          <span className="gx-fireflies-label">Round</span>
          {ROUND_LENGTHS.map((n, r) => (
            <span key={r} className="gx-fireflies-pip" data-state={r < play.round || phase === "won" ? "done" : r === play.round ? "now" : "todo"}>
              {n}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-[6px]">
          <span className="gx-fireflies-label">Misses</span>
          {Array.from({ length: MAX_MISTAKES }, (_, m) => (
            <span key={m} className="gx-fireflies-miss" data-used={m < play.mistakes} />
          ))}
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        Round {Math.min(play.round + 1, ROUNDS)} of {ROUNDS}, {play.mistakes} of {MAX_MISTAKES} mistakes used.
      </p>

      <div className="gx-fireflies-board" role="grid" aria-label="Fireflies" data-input={phase === "input"}>
        {Array.from({ length: 3 }, (_, r) => (
          <div key={r} role="row" className="contents">
            {Array.from({ length: 3 }, (_, c) => {
              const i = r * 3 + c;
              const st = cellState(i);
              return (
                <button
                  type="button"
                  key={i}
                  role="gridcell"
                  className="gx-fireflies-cell"
                  data-state={st}
                  data-cursor={keyboard && phase === "input" && cursor === i}
                  aria-disabled={phase !== "input"}
                  aria-label={`Firefly ${i + 1}, row ${rowOf(i) + 1} column ${colOf(i) + 1}${st === "lit" ? ", glowing" : st === "hint" ? ", the right one" : st === "bad" ? ", wrong" : ""}`}
                  onFocus={() => setCursor(i)}
                  onClick={() => tap(i)}
                >
                  <Glow state={st} />
                  <span className="gx-fireflies-num">{i + 1}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <p className="h-5 text-sm font-semibold text-gx-accent" role="status" aria-live="polite" data-testid="fireflies-status">
        {status}
      </p>
    </div>
  );
}
