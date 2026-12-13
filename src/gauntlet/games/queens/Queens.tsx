import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Crown, Undo2, Eraser } from "lucide-react";
import type { GameProps } from "../../contract";
import { useCompleteOnce, useGameKeys } from "../../kit";
import { EMPTY, MARK, QUEEN, type CellState, conflicts, isSolved, makePuzzle, nextState } from "./logic";
import "./queens.css";

/** Region names for screen readers; colour and pattern live in queens.css (gx-queens-r0..6). */
const REGION_NAMES = ["sand", "clay", "rose", "lilac", "sky", "teal", "moss", "slate"];
const STATE_NAMES = ["empty", "crossed out", "queen"];

export default function Queens({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const { size: n, regions, solution } = useMemo(() => makePuzzle(seed), [seed]);
  const [board, setBoard] = useState<CellState[]>(() => new Array(n * n).fill(EMPTY));
  const [history, setHistory] = useState<CellState[][]>([]);
  const [cursor, setCursor] = useState(0);
  const [won, setWon] = useState(false);
  const complete = useCompleteOnce(onComplete);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const drag = useRef<{ start: number; paint: CellState; moved: boolean } | null>(null);

  const clash = useMemo(() => conflicts(n, regions, board), [n, regions, board]);
  const queens = board.filter((s) => s === QUEEN).length;

  const progress = useRef(onProgress);
  progress.current = onProgress;
  useEffect(() => {
    const right = solution.filter((c, r) => board[r * n + c] === QUEEN).length;
    progress.current?.(clash.size ? Math.max(0, right - 1) / n : right / n);
  }, [board, clash, n, solution]);

  const commit = (next: CellState[], saveUndo = true) => {
    if (won) return;
    if (saveUndo) setHistory((h) => [...h.slice(-199), board]);
    setBoard(next);
    if (isSolved(n, regions, next)) {
      setWon(true);
      complete({ success: true }, reducedMotion ? 350 : 900);
    }
  };

  const setCell = (i: number, s: CellState) => {
    if (board[i] === s) return;
    const next = board.slice();
    next[i] = s;
    commit(next);
  };

  const undo = () => {
    if (won || !history.length) return;
    setBoard(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
  };

  const clear = () => {
    if (board.some((s) => s !== EMPTY)) commit(new Array(n * n).fill(EMPTY));
  };

  const focusCell = (i: number) => {
    setCursor(i);
    cells.current[i]?.focus({ preventScroll: true });
  };

  useGameKeys((e) => {
    const r = Math.floor(cursor / n);
    const c = cursor % n;
    const move: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (move[e.key]) {
      const [dr, dc] = move[e.key];
      focusCell(Math.min(n - 1, Math.max(0, r + dr)) * n + Math.min(n - 1, Math.max(0, c + dc)));
      return true;
    }
    const k = e.key.toLowerCase();
    if (e.key === "Enter" || e.key === " ") {
      focusCell(cursor);
      setCell(cursor, nextState(board[cursor]));
      return true;
    }
    if (k === "q") return setCell(cursor, board[cursor] === QUEEN ? EMPTY : QUEEN), true;
    if (k === "x") return setCell(cursor, board[cursor] === MARK ? EMPTY : MARK), true;
    if (e.key === "Backspace" || e.key === "Delete") return setCell(cursor, EMPTY), true;
    if (k === "z" || k === "u") return undo(), true;
  }, !won);

  const cellAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-cell]");
    return el ? Number(el.dataset.cell) : -1;
  };

  const onPointerDown = (e: ReactPointerEvent, i: number) => {
    if (won || e.button !== 0) return;
    drag.current = { start: i, paint: board[i] === MARK ? EMPTY : MARK, moved: false };
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0 || (i === d.start && !d.moved)) return;
    const next = board.slice();
    const paint = (j: number) => {
      if (d.paint === MARK ? next[j] === EMPTY : next[j] === MARK) next[j] = d.paint;
    };
    const first = !d.moved;
    if (first) {
      d.moved = true;
      paint(d.start);
    }
    paint(i);
    if (next.some((s, j) => s !== board[j])) commit(next, first);
    else if (first) setHistory((h) => [...h.slice(-199), board]);
  };

  const tap = (i: number) => {
    setCursor(i);
    setCell(i, nextState(board[i]));
  };

  const endDrag = (e?: ReactPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (e && d && !d.moved && cellAt(e.clientX, e.clientY) === d.start) tap(d.start);
  };

  const onClick = (e: ReactMouseEvent, i: number) => {
    if (e.detail === 0) tap(i);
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
        {board.map((s, i) => {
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
              onFocus={() => setCursor(i)}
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
        <button type="button" className="gx-btn gx-btn-ghost gx-queens-tool" onClick={undo} disabled={won || !history.length}>
          <Undo2 size={16} aria-hidden /> Undo
        </button>
        <button type="button" className="gx-btn gx-btn-ghost gx-queens-tool" onClick={clear} disabled={won || board.every((s) => s === EMPTY)}>
          <Eraser size={16} aria-hidden /> Clear
        </button>
      </div>
    </div>
  );
}
