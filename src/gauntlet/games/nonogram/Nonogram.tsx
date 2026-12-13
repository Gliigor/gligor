import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { Square, Undo2, X } from "lucide-react";
import type { GameProps } from "../../contract";
import { useCompleteOnce, useGameKeys } from "../../kit";
import { CELLS, CROSS, EMPTY, FILL, SIZE, colOf, generatePuzzle, isSolved, lineMatches, progressOf, rowOf, type Mark } from "./logic";
import "./nonogram.css";

type Mode = "fill" | "cross";
interface Stroke {
  pointerId: number;
  start: number;
  target: Mark;
  paint: Mark;
  axis: "row" | "col" | null;
  saved: boolean;
}

const track = (k: number) => (k < 5 ? k + 1 : k + 2);
const MARK_WORD = ["empty", "filled", "crossed out"];

export default function Nonogram({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const puzzle = useMemo(() => generatePuzzle(seed), [seed]);
  const [marks, setMarks] = useState<Mark[]>(() => new Array<Mark>(CELLS).fill(EMPTY));
  const [history, setHistory] = useState<Mark[][]>([]);
  const [mode, setMode] = useState<Mode>("fill");
  const [cursor, setCursor] = useState(0);
  const [keyboard, setKeyboard] = useState(false);
  const [done, setDone] = useState(false);
  const complete = useCompleteOnce(onComplete);
  const marksRef = useRef(marks);
  marksRef.current = marks;
  const stroke = useRef<Stroke | null>(null);
  const board = useRef<HTMLDivElement>(null);

  const maxRow = Math.max(1, ...puzzle.rowClues.map((c) => c.length));
  const maxCol = Math.max(1, ...puzzle.colClues.map((c) => c.length));
  const rowDone = useMemo(() => puzzle.rowClues.map((c, r) => lineMatches(marks, "row", r, c)), [marks, puzzle]);
  const colDone = useMemo(() => puzzle.colClues.map((c, k) => lineMatches(marks, "col", k, c)), [marks, puzzle]);

  useEffect(() => {
    onProgress?.(progressOf(marks, puzzle));
    if (!done && isSolved(marks, puzzle)) {
      setDone(true);
      stroke.current = null;
      complete({ success: true, detail: `The picture was a ${puzzle.name.toLowerCase()}`, adjustSeconds: -30 }, reducedMotion ? 600 : 1200);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marks]);

  const commit = (next: Mark[], save: boolean) => {
    const prev = marksRef.current;
    if (save) setHistory((h) => [...h.slice(-199), prev]);
    marksRef.current = next;
    setMarks(next);
  };

  /** Tap or keyboard action on one cell: put the mode's mark there, or take it away if it is already there. */
  const act = (i: number, target: Mark) => {
    if (done) return;
    const next = marksRef.current.slice();
    next[i] = next[i] === target ? EMPTY : target;
    commit(next, true);
  };

  const paintTo = (i: number) => {
    const s = stroke.current;
    if (!s) return;
    if (!s.axis && i !== s.start) s.axis = rowOf(i) === rowOf(s.start) ? "row" : colOf(i) === colOf(s.start) ? "col" : null;
    if (!s.axis) return;
    const cells: number[] = [];
    if (s.axis === "row") {
      const r = rowOf(s.start);
      const [a, b] = [colOf(s.start), colOf(i)].sort((x, y) => x - y);
      for (let c = a; c <= b; c++) cells.push(r * SIZE + c);
    } else {
      const c = colOf(s.start);
      const [a, b] = [rowOf(s.start), rowOf(i)].sort((x, y) => x - y);
      for (let r = a; r <= b; r++) cells.push(r * SIZE + c);
    }
    const cur = marksRef.current;
    const next = cur.slice();
    let changed = false;
    for (const k of cells) {
      const ok = s.paint === EMPTY ? cur[k] === s.target : cur[k] === EMPTY;
      if (ok && next[k] !== s.paint) {
        next[k] = s.paint;
        changed = true;
      }
    }
    if (changed) {
      commit(next, !s.saved);
      s.saved = true;
    }
  };

  const cellAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-cell]");
    return el && board.current?.contains(el) ? Number(el.dataset.cell) : -1;
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    if (done || stroke.current || (e.pointerType === "mouse" && e.button !== 0 && e.button !== 2)) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0) return;
    e.preventDefault();
    const target: Mark = e.button === 2 || mode === "cross" ? CROSS : FILL;
    const cur = marksRef.current[i];
    stroke.current = { pointerId: e.pointerId, start: i, target, paint: cur === target ? EMPTY : target, axis: null, saved: true };
    setKeyboard(false);
    setCursor(i);
    act(i, target);
  };

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const s = stroke.current;
      if (!s || e.pointerId !== s.pointerId) return;
      const i = cellAt(e.clientX, e.clientY);
      if (i >= 0) paintTo(i);
    };
    const end = (e: PointerEvent) => {
      if (stroke.current?.pointerId === e.pointerId) stroke.current = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  });

  const undo = () => {
    if (done || !history.length) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    marksRef.current = prev;
    setMarks(prev);
  };

  const moveCursor = (dr: number, dc: number) => {
    setKeyboard(true);
    const r = Math.min(SIZE - 1, Math.max(0, rowOf(cursor) + dr));
    const c = Math.min(SIZE - 1, Math.max(0, colOf(cursor) + dc));
    const next = r * SIZE + c;
    setCursor(next);
    if (board.current?.contains(document.activeElement)) board.current.querySelector<HTMLElement>(`[data-cell="${next}"]`)?.focus();
  };

  useGameKeys((e) => {
    const control = e.target instanceof Element && e.target.closest("button, a, summary, [role='button']");
    if (control && !board.current?.contains(control)) return;
    const k = e.key;
    if (k === "ArrowUp") return moveCursor(-1, 0), true;
    if (k === "ArrowDown") return moveCursor(1, 0), true;
    if (k === "ArrowLeft") return moveCursor(0, -1), true;
    if (k === "ArrowRight") return moveCursor(0, 1), true;
    if (k === "Enter" || k === " ") return setKeyboard(true), act(cursor, mode === "fill" ? FILL : CROSS), true;
    if (k === "f" || k === "F") return setKeyboard(true), act(cursor, FILL), true;
    if (k === "x" || k === "X") return setKeyboard(true), act(cursor, CROSS), true;
    if (k === "Backspace" || k === "Delete") {
      if (marksRef.current[cursor] !== EMPTY) act(cursor, marksRef.current[cursor]);
      return true;
    }
    if (k === "m" || k === "M") return setMode((m) => (m === "fill" ? "cross" : "fill")), true;
    if (k === "z" || k === "Z" || k === "u" || k === "U") return undo(), true;
  }, !done);

  const cr = rowOf(cursor);
  const cc = colOf(cursor);
  const template = "repeat(5, var(--cell)) 1px repeat(5, var(--cell))";

  return (
    <div
      className="gx-nonogram flex flex-col items-center gap-2 select-none"
      data-motion={reducedMotion ? "reduce" : "ok"}
      data-done={done}
      style={{ ["--mr" as string]: maxRow, ["--mc" as string]: maxCol }}
    >
      <div className="gx-nonogram-frame">
        <div aria-hidden />
        <div className="gx-nonogram-cols" style={{ gridTemplateColumns: template }} aria-label="Column clues">
          {puzzle.colClues.map((clue, c) => (
            <div
              key={c}
              className="gx-nonogram-colclue"
              style={{ gridColumn: track(c) }}
              data-done={colDone[c]}
              data-hot={!done && keyboard && c === cc}
              aria-label={`Column ${c + 1}: ${clue.length ? clue.join(" ") : "0"}${colDone[c] ? ", matches" : ""}`}
            >
              {(clue.length ? clue : [0]).map((n, j) => (
                <span key={j}>{n}</span>
              ))}
            </div>
          ))}
        </div>
        <div className="gx-nonogram-rows" style={{ gridTemplateRows: template }} aria-label="Row clues">
          {puzzle.rowClues.map((clue, r) => (
            <div
              key={r}
              className="gx-nonogram-rowclue"
              style={{ gridRow: track(r) }}
              data-done={rowDone[r]}
              data-hot={!done && keyboard && r === cr}
              aria-label={`Row ${r + 1}: ${clue.length ? clue.join(" ") : "0"}${rowDone[r] ? ", matches" : ""}`}
            >
              {(clue.length ? clue : [0]).map((n, j) => (
                <span key={j}>{n}</span>
              ))}
            </div>
          ))}
        </div>
        <div
          ref={board}
          className="gx-nonogram-board"
          role="grid"
          aria-label="Nonogram grid"
          style={{ gridTemplateColumns: template, gridTemplateRows: template }}
          onPointerDown={onPointerDown}
          onContextMenu={(e) => e.preventDefault()}
        >
          {marks.map((m, i) => {
            const r = rowOf(i);
            const c = colOf(i);
            return (
              <button
                type="button"
                key={i}
                role="gridcell"
                data-cell={i}
                data-mark={m}
                data-cursor={keyboard && !done && i === cursor}
                data-tint={done ? puzzle.tint : undefined}
                tabIndex={i === cursor ? 0 : -1}
                className="gx-nonogram-cell"
                style={{ gridRow: track(r), gridColumn: track(c) }}
                aria-label={`Row ${r + 1} column ${c + 1}, ${MARK_WORD[m]}`}
                aria-selected={i === cursor}
                onFocus={() => setCursor(i)}
                onClick={(e) => {
                  if (e.detail === 0) act(i, mode === "fill" ? FILL : CROSS);
                }}
              />
            );
          })}
        </div>
      </div>

      <div className="flex w-full items-center justify-center gap-2">
        <div className="gx-nonogram-modes" role="radiogroup" aria-label="Tap mode">
          <button type="button" role="radio" aria-checked={mode === "fill"} className="gx-nonogram-mode" onClick={() => setMode("fill")} disabled={done}>
            <Square size={15} fill="currentColor" aria-hidden /> Fill
          </button>
          <button type="button" role="radio" aria-checked={mode === "cross"} className="gx-nonogram-mode" onClick={() => setMode("cross")} disabled={done}>
            <X size={16} strokeWidth={3} aria-hidden /> Mark
          </button>
        </div>
        <button type="button" className="gx-nonogram-tool" onClick={undo} disabled={done || !history.length} aria-label="Undo">
          <Undo2 size={18} aria-hidden />
        </button>
      </div>

      <p className="h-5 text-sm font-semibold text-gx-accent" role="status" aria-live="polite">
        {done ? `${puzzle.name}!` : ""}
      </p>
    </div>
  );
}
