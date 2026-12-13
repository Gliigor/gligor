import { PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { Lightbulb, RotateCcw } from "lucide-react";
import type { GameProps } from "../../contract";
import { useCompleteOnce, useGameKeys } from "../../kit";
import { CELLS, HINT_COST, SIZE, adjacent, colOf, isSolved, linked, makePuzzle, rowOf, scoreOf } from "./logic";
import "./flow.css";

const COLORS = ["#f5d37a", "#66d8d2", "#ef7f74", "#9be86c", "#b48cf2", "#f2a65a", "#6aa7e0", "#f08fc0"];
const LETTERS = "ABCDEFGH";

export default function VineLinks({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const puzzle = useMemo(() => makePuzzle(seed), [seed]);
  const [vines, setVines] = useState<number[][]>(() => puzzle.pairs.map(() => []));
  const [active, setActive] = useState<number | null>(null);
  const [cursor, setCursor] = useState(puzzle.pairs[0][0]);
  const [hints, setHints] = useState(0);
  const [done, setDone] = useState(false);
  const dragging = useRef(false);
  const board = useRef<HTMLDivElement>(null);
  const complete = useCompleteOnce(onComplete);

  const dotOf = useMemo(() => {
    const m = new Map<number, number>();
    puzzle.pairs.forEach(([a, b], k) => (m.set(a, k), m.set(b, k)));
    return m;
  }, [puzzle]);
  const owner = useMemo(() => {
    const m = new Map<number, number>();
    vines.forEach((v, k) => v.forEach((c) => m.set(c, k)));
    return m;
  }, [vines]);

  useEffect(() => {
    const filled = new Set(vines.flat()).size;
    onProgress?.(filled / CELLS);
    if (!done && isSolved(puzzle, vines)) {
      setDone(true);
      setActive(null);
      complete({ success: true, adjustSeconds: scoreOf(hints) }, reducedMotion ? 200 : 800);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vines]);

  /** Start (or pick up) a vine at cell i. */
  const grab = (i: number): number | null => {
    const dot = dotOf.get(i);
    if (dot !== undefined) {
      setVines((vs) => vs.map((v, k) => (k === dot ? [i] : v)));
      setActive(dot);
      return dot;
    }
    const k = owner.get(i);
    if (k !== undefined) {
      setVines((vs) => vs.map((v, j) => (j === k ? v.slice(0, v.indexOf(i) + 1) : v)));
      setActive(k);
      return k;
    }
    setActive(null);
    return null;
  };

  /** Grow the active vine into cell i (or pull it back if i is already on it). */
  const extend = (k: number, i: number) => {
    setVines((vs) => {
      const v = vs[k];
      const head = v[v.length - 1];
      if (head === undefined || head === i) return vs;
      const back = v.indexOf(i);
      if (back >= 0) return vs.map((x, j) => (j === k ? v.slice(0, back + 1) : x));
      if (!adjacent(head, i)) return vs;
      if (v.length > 1 && linked(puzzle, k, v)) return vs; // already joined
      const dot = dotOf.get(i);
      if (dot !== undefined && dot !== k) return vs; // someone else's dot
      if (dot === k && i === v[0]) return vs;
      // Drawing through another vine cuts it there.
      return vs.map((x, j) => {
        if (j === k) return [...v, i];
        const at = x.indexOf(i);
        return at >= 0 ? x.slice(0, Math.max(1, at)) : x;
      });
    });
  };

  const cellAt = (e: PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const i = el?.closest<HTMLElement>("[data-cell]")?.dataset.cell;
    return i === undefined ? null : Number(i);
  };

  const onDown = (e: PointerEvent) => {
    if (done) return;
    const i = cellAt(e);
    if (i === null) return;
    setCursor(i);
    // Tap next to the end of the vine you're drawing: keep growing it (tap-tap drawing).
    const v = active !== null ? vines[active] : null;
    if (v && v.length && !dotOf.has(i) && adjacent(v[v.length - 1], i) && !owner.has(i)) {
      extend(active!, i);
    } else if (grab(i) === null) return;
    dragging.current = true;
    board.current?.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging.current || active === null) return;
    const i = cellAt(e);
    if (i !== null) {
      setCursor(i);
      extend(active, i);
    }
  };
  const onUp = () => {
    dragging.current = false;
  };

  const hint = () => {
    if (done) return;
    const k = puzzle.pairs.findIndex((_, j) => vines[j].join() !== puzzle.solution[j].join() && vines[j].slice().reverse().join() !== puzzle.solution[j].join());
    if (k < 0) return;
    const sol = puzzle.solution[k];
    setHints((h) => h + 1);
    setVines((vs) =>
      vs.map((x, j) => {
        if (j === k) return sol;
        const cut = x.findIndex((c) => sol.includes(c));
        return cut >= 0 ? x.slice(0, Math.max(1, cut)).filter((c) => !sol.includes(c)) : x;
      }),
    );
    setActive(null);
  };
  const reset = () => {
    if (done) return;
    setVines(puzzle.pairs.map(() => []));
    setActive(null);
  };

  useGameKeys((e) => {
    const move = (dr: number, dc: number) => {
      const r = Math.min(SIZE - 1, Math.max(0, rowOf(cursor) + dr));
      const c = Math.min(SIZE - 1, Math.max(0, colOf(cursor) + dc));
      const n = r * SIZE + c;
      setCursor(n);
      if (active !== null) extend(active, n);
    };
    if (e.key === "ArrowUp") return move(-1, 0), true;
    if (e.key === "ArrowDown") return move(1, 0), true;
    if (e.key === "ArrowLeft") return move(0, -1), true;
    if (e.key === "ArrowRight") return move(0, 1), true;
    if (e.key === "Enter" || e.key === " ") {
      if (active !== null) setActive(null);
      else grab(cursor);
      return true;
    }
    if (e.key === "Escape") return setActive(null), true;
  }, !done);

  const center = (c: number) => ({ x: colOf(c) + 0.5, y: rowOf(c) + 0.5 });

  return (
    <div className="gx-flow flex flex-col items-center gap-3" data-done={done}>
      <div
        ref={board}
        className="gx-flow-board"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        role="grid"
        aria-label="Vine links board"
      >
        {Array.from({ length: CELLS }, (_, i) => {
          const k = owner.get(i);
          const dot = dotOf.get(i);
          return (
            <div
              key={i}
              data-cell={i}
              role="gridcell"
              className="gx-flow-cell"
              data-cursor={i === cursor}
              style={k !== undefined ? { background: `${COLORS[k]}2e` } : undefined}
              aria-label={`${dot !== undefined ? `Dot ${LETTERS[dot]}` : k !== undefined ? `Vine ${LETTERS[k]}` : "Empty"}`}
            />
          );
        })}
        <svg className="gx-flow-lines" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
          {vines.map((v, k) =>
            v.length > 1 ? (
              <polyline
                key={k}
                points={v.map((c) => `${center(c).x},${center(c).y}`).join(" ")}
                fill="none"
                stroke={COLORS[k]}
                strokeWidth={active === k ? 0.36 : 0.3}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={linked(puzzle, k, v) ? 1 : 0.85}
              />
            ) : null,
          )}
          {puzzle.pairs.map(([a, b], k) =>
            [a, b].map((c) => (
              <g key={`${k}-${c}`}>
                <circle cx={center(c).x} cy={center(c).y} r={0.36} fill={COLORS[k]} stroke="#06120f" strokeWidth={0.05} />
                <text x={center(c).x} y={center(c).y + 0.13} textAnchor="middle" fontSize={0.38} fontWeight={800} fill="#06120f">
                  {LETTERS[k]}
                </text>
              </g>
            )),
          )}
        </svg>
      </div>
      <div className="flex gap-2">
        <button type="button" className="gx-btn gx-btn-ghost !px-3 !py-1.5 text-xs" onClick={reset} disabled={done}>
          <RotateCcw size={14} aria-hidden /> Clear
        </button>
        <button type="button" className="gx-btn gx-btn-ghost !px-3 !py-1.5 text-xs" onClick={hint} disabled={done}>
          <Lightbulb size={14} aria-hidden /> Show a vine <span className="text-gx-bad">+{HINT_COST}s</span>
        </button>
      </div>
    </div>
  );
}
