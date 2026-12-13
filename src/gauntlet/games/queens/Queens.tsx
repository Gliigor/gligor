import { useEffect, useMemo, useReducer, useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Crown, Undo2, Eraser } from "lucide-react";
import type { GameProps } from "../../contract";
import { useCompleteOnce, useGameKeys } from "../../kit";
import { EMPTY, MARK, QUEEN, type CellState, type PlayAction, conflicts, makePuzzle, newPlay, play } from "./logic";
import "./queens.css";

/** Region names for screen readers; colour and pattern live in queens.css (gx-queens-r0..7). */
const REGION_NAMES = ["sand", "clay", "rose", "lilac", "sky", "teal", "moss", "slate"];
const STATE_NAMES = ["empty", "crossed out", "queen"];
const MOVES: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

export default function Queens({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const puzzle = useMemo(() => makePuzzle(seed), [seed]);
  const { size: n, regions, solution } = puzzle;
  const [state, dispatch] = useReducer((s: ReturnType<typeof newPlay>, a: PlayAction) => play(puzzle, s, a), n, newPlay);
  const { board, cursor, won, history } = state;
  const complete = useCompleteOnce(onComplete);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const drag = useRef<{ start: number; to: typeof EMPTY | typeof MARK; moved: boolean } | null>(null);
  const keyboardFocus = useRef(false);

  const clash = useMemo(() => conflicts(n, regions, board), [n, regions, board]);
  const queens = board.filter((s) => s === QUEEN).length;

  const progress = useRef(onProgress);
  progress.current = onProgress;
  useEffect(() => {
    const right = solution.filter((c, r) => board[r * n + c] === QUEEN).length;
    progress.current?.(clash.size ? Math.max(0, right - 1) / n : right / n);
  }, [board, clash, n, solution]);

  useEffect(() => {
    if (won) complete({ success: true, adjustSeconds: -5 }, reducedMotion ? 350 : 900);
  }, [won, complete, reducedMotion]);

  useEffect(() => {
    if (!keyboardFocus.current) return;
    keyboardFocus.current = false;
    cells.current[cursor]?.focus({ preventScroll: true });
  });

  useGameKeys((e) => {
    // Undo/Clear take Enter and Space themselves while focused; every other key goes back to the board.
    if ((e.key === "Enter" || e.key === " ") && (e.target as HTMLElement | null)?.closest?.(".gx-queens-tool")) return;
    const k = e.key.toLowerCase();
    let action: PlayAction | null = null;
    if (MOVES[e.key]) action = { type: "move", dr: MOVES[e.key][0], dc: MOVES[e.key][1] };
    else if (e.key === "Enter" || e.key === " ") action = { type: "cycle" };
    else if (k === "q") action = { type: "toggle", to: QUEEN };
    else if (k === "x") action = { type: "toggle", to: MARK };
    else if (e.key === "Backspace" || e.key === "Delete") action = { type: "erase" };
    else if (k === "z" || k === "u") action = { type: "undo" };
    if (!action) return;
    keyboardFocus.current = true;
    dispatch(action);
    return true;
  }, !won);

  const cellAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-cell]");
    return el ? Number(el.dataset.cell) : -1;
  };

  const onPointerDown = (e: ReactPointerEvent, i: number) => {
    if (won || e.button !== 0) return;
    drag.current = { start: i, to: board[i] === MARK ? EMPTY : MARK, moved: false };
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0 || (i === d.start && !d.moved)) return;
    const begin = !d.moved;
    d.moved = true;
    dispatch({ type: "paint", cells: begin ? [d.start, i] : [i], to: d.to, begin });
  };

  const endDrag = (e?: ReactPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (e && d && !d.moved && cellAt(e.clientX, e.clientY) === d.start) dispatch({ type: "cycle", i: d.start });
  };

  /** Pointer taps are handled on pointerup (reliable on touch, and drags don't count as taps); detail 0 = keyboard or assistive tech. */
  const onClick = (e: ReactMouseEvent, i: number) => {
    if (e.detail === 0) dispatch({ type: "cycle", i });
  };

  const edge = (i: number, j: number | null) => (j === null || regions[j] !== regions[i] ? "1" : "0");

  return (
    <div className="gx-queens flex flex-col items-center gap-3 select-none" data-motion={reducedMotion ? "reduce" : "ok"} data-won={won || undefined}>
      <div
        className="gx-queens-board"
        style={{ ["--n" as string]: n }}
        role="group"
        aria-label={`Queens board, ${n} by ${n}`}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={() => endDrag()}
        onPointerLeave={() => endDrag()}
      >
        {board.map((s: CellState, i) => {
          const r = Math.floor(i / n);
          const c = i % n;
          const bad = clash.has(i);
          return (
            <button
              key={i}
              ref={(el) => (cells.current[i] = el)}
              type="button"
              data-cell={i}
              tabIndex={i === cursor ? 0 : -1}
              className={`gx-queens-cell gx-queens-r${regions[i]}${bad ? " gx-queens-bad" : ""}`}
              data-t={edge(i, r > 0 ? i - n : null)}
              data-b={edge(i, r < n - 1 ? i + n : null)}
              data-l={edge(i, c > 0 ? i - 1 : null)}
              data-r={edge(i, c < n - 1 ? i + 1 : null)}
              aria-label={`Row ${r + 1}, column ${c + 1}, ${REGION_NAMES[regions[i]]} region, ${STATE_NAMES[s]}${bad ? ", clashes" : ""}`}
              onPointerDown={(e) => onPointerDown(e, i)}
              onFocus={() => dispatch({ type: "cursor", i })}
              onClick={(e) => onClick(e, i)}
            >
              {s === QUEEN && <Crown className="gx-queens-crown" aria-hidden strokeWidth={2.2} />}
              {s === MARK && <span className="gx-queens-x" aria-hidden />}
            </button>
          );
        })}
      </div>

      <p className={`h-5 text-sm font-semibold ${won ? "text-gx-good" : clash.size ? "text-gx-bad" : "text-gx-muted"}`} role="status" aria-live="polite">
        {won ? "Solved!" : clash.size ? "Some queens clash (striped)" : `${queens} / ${n} queens`}
      </p>

      <div className="flex gap-2">
        <button type="button" className="gx-btn gx-btn-ghost gx-queens-tool" onClick={() => dispatch({ type: "undo" })} disabled={won || !history.length}>
          <Undo2 size={16} aria-hidden /> Undo
        </button>
        <button type="button" className="gx-btn gx-btn-ghost gx-queens-tool" onClick={() => dispatch({ type: "clear" })} disabled={won || board.every((s) => s === EMPTY)}>
          <Eraser size={16} aria-hidden /> Clear
        </button>
      </div>
    </div>
  );
}
