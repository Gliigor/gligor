import { useEffect, useMemo, useState } from "react";
import { CornerDownLeft, Delete, Eye, SpellCheck } from "lucide-react";
import type { GameProps } from "../../contract";
import { useCompleteOnce, useGameKeys } from "../../kit";
import {
  CHECK_COST,
  REVEAL_COST,
  SIZE,
  answerAt,
  cellNumber,
  cellsOf,
  clueAt,
  isFull,
  isSolved,
  pickPuzzle,
  scoreOf,
} from "./logic";
import "./crossword.css";

const KEYS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
type Dir = "across" | "down";

export default function Crossword({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const puzzle = useMemo(() => pickPuzzle(seed), [seed]);
  const [letters, setLetters] = useState<string[]>(() => Array(SIZE * SIZE).fill(""));
  const [cell, setCell] = useState(0);
  const [dir, setDir] = useState<Dir>("across");
  const [checks, setChecks] = useState(0);
  const [reveals, setReveals] = useState(0);
  const [shown, setShown] = useState<Set<number>>(new Set());
  const [wrong, setWrong] = useState<Set<number>>(new Set());
  const [done, setDone] = useState(false);
  const [note, setNote] = useState("");
  const complete = useCompleteOnce(onComplete);

  const clue = clueAt(puzzle, cell, dir);
  const inClue = new Set(cellsOf(clue));

  useEffect(() => {
    const right = letters.filter((l, i) => l === answerAt(puzzle, i)).length;
    onProgress?.(right / letters.length);
    if (done || !isFull(letters)) return setNote("");
    if (isSolved(puzzle, letters)) {
      setDone(true);
      setNote(checks || reveals ? "Solved!" : "Clean solve!");
      complete({ success: true, adjustSeconds: scoreOf(checks, reveals) }, reducedMotion ? 200 : 900);
    } else {
      setNote("Not quite — something's off. Keep going or check.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [letters]);

  const moveInClue = (step: number) => {
    const cells = cellsOf(clue);
    const k = cells.indexOf(cell) + step;
    if (k >= 0 && k < cells.length) setCell(cells[k]);
  };
  const nextClue = (back = false) => {
    const order = puzzle.clues;
    const k = order.indexOf(clue);
    const n = order[(k + (back ? -1 : 1) + order.length) % order.length];
    setDir(n.dir);
    setCell(cellsOf(n).find((i) => !letters[i]) ?? cellsOf(n)[0]);
  };

  const type = (ch: string) => {
    if (done || shown.has(cell)) return moveInClue(1);
    setLetters((l) => l.map((x, i) => (i === cell ? ch.toUpperCase() : x)));
    setWrong((w) => {
      const n = new Set(w);
      n.delete(cell);
      return n;
    });
    const cells = cellsOf(clue);
    const after = cells.slice(cells.indexOf(cell) + 1).find((i) => !letters[i]);
    if (after !== undefined) setCell(after);
    else moveInClue(1);
  };
  const back = () => {
    if (done) return;
    if (letters[cell] && !shown.has(cell)) setLetters((l) => l.map((x, i) => (i === cell ? "" : x)));
    else moveInClue(-1);
  };
  const tap = (i: number) => {
    if (i === cell) setDir((d) => (d === "across" ? "down" : "across"));
    else setCell(i);
  };
  const arrow = (dr: number, dc: number) => {
    const r = Math.min(SIZE - 1, Math.max(0, Math.floor(cell / SIZE) + dr));
    const c = Math.min(SIZE - 1, Math.max(0, (cell % SIZE) + dc));
    setDir(dr ? "down" : "across");
    setCell(r * SIZE + c);
  };

  const check = () => {
    if (done) return;
    setChecks((n) => n + 1);
    setWrong(new Set(letters.map((l, i) => (l && l !== answerAt(puzzle, i) ? i : -1)).filter((i) => i >= 0)));
  };
  const reveal = () => {
    if (done || letters[cell] === answerAt(puzzle, cell)) return;
    setReveals((n) => n + 1);
    setShown((s) => new Set(s).add(cell));
    setLetters((l) => l.map((x, i) => (i === cell ? answerAt(puzzle, i) : x)));
    setWrong((w) => {
      const n = new Set(w);
      n.delete(cell);
      return n;
    });
  };

  useGameKeys((e) => {
    if (/^[a-zA-Z]$/.test(e.key)) return type(e.key), true;
    if (e.key === "Backspace" || e.key === "Delete") return back(), true;
    if (e.key === "Tab" || e.key === "Enter") return nextClue(e.shiftKey), true;
    if (e.key === " ") return setDir((d) => (d === "across" ? "down" : "across")), true;
    if (e.key === "ArrowUp") return arrow(-1, 0), true;
    if (e.key === "ArrowDown") return arrow(1, 0), true;
    if (e.key === "ArrowLeft") return arrow(0, -1), true;
    if (e.key === "ArrowRight") return arrow(0, 1), true;
  }, !done);

  const penalty = checks * CHECK_COST + reveals * REVEAL_COST;

  return (
    <div className="gx-crossword flex select-none flex-col items-center gap-2" data-done={done}>
      <button
        type="button"
        className="gx-crossword-clue w-full rounded-xl px-3 py-2 text-left text-sm"
        onClick={() => nextClue()}
        aria-label={`Clue ${clue.num} ${clue.dir}: ${clue.text}. Tap for the next clue.`}
      >
        <b className="mr-2 font-gx-mono text-gx-accent">
          {clue.num}
          {clue.dir === "across" ? "A" : "D"}
        </b>
        {clue.text}
      </button>

      <div className="gx-crossword-grid" role="grid" aria-label="Crossword">
        {letters.map((l, i) => {
          const num = cellNumber(i);
          return (
            <button
              key={i}
              type="button"
              role="gridcell"
              className="gx-crossword-cell"
              data-active={i === cell}
              data-inclue={inClue.has(i)}
              data-wrong={wrong.has(i)}
              data-shown={shown.has(i)}
              onClick={() => tap(i)}
              aria-label={`Row ${Math.floor(i / SIZE) + 1}, column ${(i % SIZE) + 1}${l ? `, ${l}` : ", empty"}`}
            >
              {num && <span className="gx-crossword-num">{num}</span>}
              {l}
            </button>
          );
        })}
      </div>

      <p className="h-5 text-sm font-semibold text-gx-accent" role="status" aria-live="polite">
        {note || (penalty ? <span className="text-gx-bad">Hints so far: +{penalty}s</span> : "")}
      </p>

      <div className="flex gap-2">
        <button type="button" className="gx-btn gx-btn-ghost !px-3 !py-1.5 text-xs" onClick={check} disabled={done}>
          <SpellCheck size={14} aria-hidden /> Check <span className="text-gx-bad">+{CHECK_COST}s</span>
        </button>
        <button type="button" className="gx-btn gx-btn-ghost !px-3 !py-1.5 text-xs" onClick={reveal} disabled={done}>
          <Eye size={14} aria-hidden /> Reveal letter <span className="text-gx-bad">+{REVEAL_COST}s</span>
        </button>
      </div>

      <div className="flex w-full flex-col items-center gap-[5px]" aria-label="Keyboard">
        {KEYS.map((row, r) => (
          <div key={row} className="flex w-full justify-center gap-[4px]">
            {r === 2 && (
              <button type="button" className="gx-crossword-key gx-crossword-wide" onClick={() => nextClue()} aria-label="Next clue">
                <CornerDownLeft size={16} />
              </button>
            )}
            {row.split("").map((ch) => (
              <button type="button" key={ch} className="gx-crossword-key" onClick={() => type(ch)}>
                {ch}
              </button>
            ))}
            {r === 2 && (
              <button type="button" className="gx-crossword-key gx-crossword-wide" onClick={back} aria-label="Backspace">
                <Delete size={16} />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
