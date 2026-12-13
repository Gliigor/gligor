import { useEffect, useMemo, useRef, useState } from "react";
import { Moon, RotateCcw, Sun, Undo2 } from "lucide-react";
import type { GameProps } from "../../contract";
import { useCompleteOnce, useGameKeys } from "../../kit";
import {
  CELLS,
  EMPTY,
  MOON,
  SAME,
  SIZE,
  SUN,
  type Cell,
  colOf,
  cycle,
  findViolations,
  generatePuzzle,
  hIndex,
  isSolved,
  rowOf,
  vIndex,
} from "./logic";
import "./tango.css";

const NAME: Record<Cell, string> = { 0: "empty", 1: "sun", 2: "moon" };

function Glyph({ value }: { value: Cell }) {
  if (value === SUN) return <Sun className="gx-tango-sym gx-tango-sun" strokeWidth={2.4} aria-hidden />;
  if (value === MOON) return <Moon className="gx-tango-sym gx-tango-moon" strokeWidth={2.2} aria-hidden />;
  return null;
}

export default function Tango({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const puzzle = useMemo(() => generatePuzzle(seed), [seed]);
  const [grid, setGrid] = useState<Cell[]>(() => puzzle.givens.slice());
  const [history, setHistory] = useState<Cell[][]>([]);
  const [cursor, setCursor] = useState(() => Math.max(0, puzzle.givens.indexOf(EMPTY)));
  const [done, setDone] = useState(false);
  const complete = useCompleteOnce(onComplete);
  const cells = useRef<Array<HTMLButtonElement | null>>([]);
  const toolbar = useRef<HTMLDivElement>(null);

  const bad = useMemo(() => findViolations(grid, puzzle), [grid, puzzle]);
  const toFill = useMemo(() => puzzle.givens.filter((g) => !g).length, [puzzle]);

  useEffect(() => {
    const right = grid.filter((x, i) => !puzzle.givens[i] && x === puzzle.solution[i]).length;
    onProgress?.(toFill ? right / toFill : 1);
    if (!done && isSolved(grid, puzzle)) {
      setDone(true);
      complete({ success: true, adjustSeconds: -10 }, reducedMotion ? 150 : 700);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid]);

  const set = (i: number, value: (old: Cell) => Cell) => {
    if (done || puzzle.givens[i]) return;
    const next = value(grid[i]);
    if (next === grid[i]) return;
    setHistory((h) => [...h, grid]);
    setGrid((g) => {
      const copy = g.slice();
      copy[i] = next;
      return copy;
    });
  };
  const undo = () => {
    if (done || !history.length) return;
    setGrid(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
  };
  const clear = () => {
    if (done || grid.every((x, i) => x === puzzle.givens[i])) return;
    setHistory((h) => [...h, grid]);
    setGrid(puzzle.givens.slice());
  };
  const move = (dr: number, dc: number) => {
    const r = Math.min(SIZE - 1, Math.max(0, rowOf(cursor) + dr));
    const c = Math.min(SIZE - 1, Math.max(0, colOf(cursor) + dc));
    const i = r * SIZE + c;
    setCursor(i);
    cells.current[i]?.focus();
  };

  useGameKeys((e) => {
    if (toolbar.current?.contains(document.activeElement)) return;
    const k = e.key.toLowerCase();
    if (k === "arrowup") return move(-1, 0), true;
    if (k === "arrowdown") return move(1, 0), true;
    if (k === "arrowleft") return move(0, -1), true;
    if (k === "arrowright") return move(0, 1), true;
    if (k === "enter" || k === " ") return set(cursor, cycle), true;
    if (k === "s" || k === "1") return set(cursor, () => SUN), true;
    if (k === "m" || k === "2") return set(cursor, () => MOON), true;
    if (k === "backspace" || k === "delete" || k === "0") return set(cursor, () => EMPTY), true;
    if (k === "u") return undo(), true;
  }, !done);

  const markers = [
    ...puzzle.h.map((e, idx) => {
      const r = Math.floor(idx / (SIZE - 1));
      const c = idx % (SIZE - 1);
      return { key: `h${idx}`, e, bad: bad.h.has(idx), x: `calc(${c + 1} * var(--cell) + ${c + 0.5} * var(--gap))`, y: `calc(${r} * (var(--cell) + var(--gap)) + var(--cell) / 2)` };
    }),
    ...puzzle.v.map((e, idx) => {
      const r = Math.floor(idx / SIZE);
      const c = idx % SIZE;
      return { key: `v${idx}`, e, bad: bad.v.has(idx), x: `calc(${c} * (var(--cell) + var(--gap)) + var(--cell) / 2)`, y: `calc(${r + 1} * var(--cell) + ${r + 0.5} * var(--gap))` };
    }),
  ].filter((m) => m.e);

  const edgeLabel = (i: number) => {
    const r = rowOf(i);
    const c = colOf(i);
    const parts: string[] = [];
    const say = (e: number, where: string) => e && parts.push(`${e === SAME ? "same as" : "opposite of"} ${where}`);
    if (c < SIZE - 1) say(puzzle.h[hIndex(r, c)], "right");
    if (c > 0) say(puzzle.h[hIndex(r, c - 1)], "left");
    if (r < SIZE - 1) say(puzzle.v[vIndex(r, c)], "below");
    if (r > 0) say(puzzle.v[vIndex(r - 1, c)], "above");
    return parts.length ? `, ${parts.join(", ")}` : "";
  };

  const status = done ? "Solved!" : bad.reasons.slice(0, 2).join(" · ");

  return (
    <div className="gx-tango flex flex-col items-center gap-3 select-none" data-motion={reducedMotion ? "reduce" : "ok"} data-done={done}>
      <div className="gx-tango-frame">
        <div className="gx-tango-board" role="grid" aria-label="Tango grid, 6 by 6">
          {Array.from({ length: CELLS }, (_, i) => {
            const given = puzzle.givens[i] !== EMPTY;
            const wrong = bad.cells.has(i);
            return (
              <button
                type="button"
                key={i}
                ref={(el) => {
                  cells.current[i] = el;
                }}
                role="gridcell"
                className="gx-tango-cell"
                data-cell={i}
                data-given={given}
                data-value={grid[i]}
                data-bad={wrong}
                data-cursor={i === cursor}
                tabIndex={i === cursor ? 0 : -1}
                aria-label={`Row ${rowOf(i) + 1} column ${colOf(i) + 1}, ${NAME[grid[i]]}${given ? ", given" : ""}${edgeLabel(i)}${wrong ? ", breaks a rule" : ""}`}
                onFocus={() => setCursor(i)}
                onClick={() => {
                  setCursor(i);
                  set(i, cycle);
                }}
              >
                <Glyph value={grid[i]} />
              </button>
            );
          })}
          {markers.map((m) => (
            <span
              key={m.key}
              className="gx-tango-mark"
              data-bad={m.bad}
              style={{ left: m.x, top: m.y }}
              aria-hidden
            >
              {m.e === SAME ? "=" : "×"}
            </span>
          ))}
        </div>
      </div>

      <p className="gx-tango-status text-sm font-semibold" data-bad={!done && bad.reasons.length > 0} role="status" aria-live="polite">
        {status}
      </p>

      <div ref={toolbar} className="flex gap-2">
        <button type="button" className="gx-btn gx-btn-ghost gx-tango-tool" onClick={undo} disabled={done || !history.length}>
          <Undo2 size={16} aria-hidden /> Undo
        </button>
        <button
          type="button"
          className="gx-btn gx-btn-ghost gx-tango-tool"
          onClick={clear}
          disabled={done || grid.every((x, i) => x === puzzle.givens[i])}
        >
          <RotateCcw size={16} aria-hidden /> Clear
        </button>
      </div>
    </div>
  );
}
