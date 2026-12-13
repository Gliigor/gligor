import { useEffect, useMemo, useState } from "react";
import { Eraser } from "lucide-react";
import type { GameProps } from "../../contract";
import { useCompleteOnce, useGameKeys } from "../../kit";
import { BOX_COLS, BOX_ROWS, CELLS, SIZE, colOf, findConflicts, generatePuzzle, isSolved, nextEmpty, peersOf, rowOf } from "./logic";
import "./sudoku6.css";

const DIGITS = [1, 2, 3, 4, 5, 6];

export default function Sudoku6({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const { puzzle } = useMemo(() => generatePuzzle(seed), [seed]);
  const [grid, setGrid] = useState<number[]>(puzzle);
  const [selected, setSelected] = useState(() => Math.max(0, puzzle.indexOf(0)));
  const [done, setDone] = useState(false);
  const complete = useCompleteOnce(onComplete);

  const conflicts = useMemo(() => findConflicts(grid), [grid]);
  const counts = useMemo(() => {
    const c = new Array(SIZE + 1).fill(0);
    grid.forEach((d, i) => d && !conflicts.has(i) && c[d]++);
    return c;
  }, [grid, conflicts]);
  const totalEmpty = useMemo(() => puzzle.filter((d) => !d).length, [puzzle]);

  useEffect(() => {
    const good = grid.filter((d, i) => d && !puzzle[i] && !conflicts.has(i)).length;
    onProgress?.(totalEmpty ? good / totalEmpty : 1);
    if (!done && isSolved(grid)) {
      setDone(true);
      complete({ success: true, adjustSeconds: -15 }, reducedMotion ? 150 : 600);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid]);

  const place = (digit: number) => {
    if (done || puzzle[selected]) return;
    setGrid((g) => {
      if (g[selected] === digit) return g;
      const next = g.slice();
      next[selected] = digit;
      return next;
    });
  };
  const move = (dr: number, dc: number) => {
    setSelected((s) => {
      const r = Math.min(SIZE - 1, Math.max(0, rowOf(s) + dr));
      const c = Math.min(SIZE - 1, Math.max(0, colOf(s) + dc));
      return r * SIZE + c;
    });
  };

  useGameKeys((e) => {
    if (/^[1-6]$/.test(e.key)) return place(Number(e.key)), true;
    if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") return place(0), true;
    if (e.key === "ArrowUp") return move(-1, 0), true;
    if (e.key === "ArrowDown") return move(1, 0), true;
    if (e.key === "ArrowLeft") return move(0, -1), true;
    if (e.key === "ArrowRight") return move(0, 1), true;
    if (e.key === "Enter") {
      const n = nextEmpty(grid, selected);
      if (n >= 0) setSelected(n);
      return true;
    }
  }, !done);

  const selDigit = grid[selected];
  const peers = useMemo(() => new Set(peersOf(selected)), [selected]);
  const status = done
    ? "Solved!"
    : conflicts.size
      ? "Some digits repeat in a row, column or box."
      : "";

  return (
    <div className="gx-sudoku6 flex flex-col items-center gap-3 select-none" data-motion={reducedMotion ? "reduce" : "ok"}>
      <div className="gx-sudoku6-board" role="grid" aria-label="Sudoku grid">
        {Array.from({ length: CELLS }, (_, i) => {
          const r = rowOf(i);
          const c = colOf(i);
          const given = puzzle[i] !== 0;
          const d = grid[i];
          return (
            <button
              type="button"
              key={i}
              role="gridcell"
              className="gx-sudoku6-cell"
              data-given={given}
              data-selected={i === selected}
              data-peer={i !== selected && peers.has(i)}
              data-same={i !== selected && !!selDigit && d === selDigit}
              data-bad={conflicts.has(i)}
              data-boxr={c % BOX_COLS === BOX_COLS - 1 && c < SIZE - 1}
              data-boxb={r % BOX_ROWS === BOX_ROWS - 1 && r < SIZE - 1}
              aria-label={`Row ${r + 1} column ${c + 1}, ${d ? d : "empty"}${given ? ", given" : ""}${conflicts.has(i) ? ", conflict" : ""}`}
              aria-selected={i === selected}
              onClick={() => setSelected(i)}
            >
              {d || ""}
            </button>
          );
        })}
      </div>

      <p className="h-5 text-sm font-semibold text-gx-accent" role="status" aria-live="polite">
        {status}
      </p>

      <div className="gx-sudoku6-pad" aria-label="Number pad">
        {DIGITS.map((d) => (
          <button
            type="button"
            key={d}
            className="gx-sudoku6-key"
            data-done={counts[d] >= SIZE}
            onClick={() => place(d)}
            aria-label={`Place ${d}`}
          >
            {d}
          </button>
        ))}
        <button type="button" className="gx-sudoku6-key" onClick={() => place(0)} aria-label="Erase">
          <Eraser size={18} />
        </button>
      </div>
    </div>
  );
}
