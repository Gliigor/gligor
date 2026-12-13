import { useEffect, useMemo, useRef, useState } from "react";
import { Bomb, Flag, Pickaxe, X } from "lucide-react";
import type { GameProps } from "../../contract";
import { useCompleteOnce, useGameKeys } from "../../kit";
import { COLS, ROWS, CELLS, dig, flagsLeft, makePuzzle, newPlay, progress, toggleFlag, type Play } from "./logic";
import "./minesweeper.css";

const numberClass = [
  "",
  "text-gx-water",
  "text-gx-good",
  "text-gx-bad",
  "text-gx-accent",
  "text-gx-warn",
  "text-gx-water",
  "text-gx-text",
  "text-gx-muted",
];

const MOVES: Record<string, [number, number]> = {
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
};

const cellName = (i: number) => "row " + (Math.floor(i / COLS) + 1) + " column " + ((i % COLS) + 1);

export default function Minesweeper({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const puzzle = useMemo(() => makePuzzle(seed), [seed]);
  const [play, setPlay] = useState<Play>(() => newPlay(puzzle));
  const [flagMode, setFlagMode] = useState(false);
  const [cursor, setCursor] = useState(() => Math.max(0, newPlay(puzzle).revealed.indexOf(false)));
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const refocus = useRef(false);
  const complete = useCompleteOnce(onComplete);
  const over = play.status !== "playing";

  useEffect(() => {
    if (refocus.current) {
      refocus.current = false;
      cells.current[cursor]?.focus();
    }
  }, [cursor]);

  const apply = (next: Play) => {
    if (next === play) return;
    setPlay(next);
    onProgress?.(progress(puzzle, next));
    if (next.status === "won") complete({ success: true, adjustSeconds: -15 }, reducedMotion ? 150 : 700);
    else if (next.status === "lost") {
      // The further you got, the smaller the penalty for the mine.
      const cleared = progress(puzzle, next);
      complete({ success: false, detail: `Stepped on a mine at ${Math.round(cleared * 100)}% cleared`, adjustSeconds: Math.round(60 * (1 - cleared)) }, reducedMotion ? 500 : 1300);
    }
  };

  const press = (i: number, flag: boolean) => {
    setCursor(i);
    apply(flag ? toggleFlag(play, i) : dig(puzzle, play, i));
  };

  useGameKeys((e) => {
    const move = MOVES[e.key];
    if (move) {
      const r = Math.floor(cursor / COLS);
      const c = cursor % COLS;
      const rr = Math.min(ROWS - 1, Math.max(0, r + move[0]));
      const cc = Math.min(COLS - 1, Math.max(0, c + move[1]));
      refocus.current = true;
      setCursor(rr * COLS + cc);
      return true;
    }
    const onToggle = (e.target as HTMLElement | null)?.closest?.("[data-gx-ms-toggle]");
    if ((e.key === "Enter" || e.key === " ") && !onToggle) return press(cursor, flagMode), true;
    if (e.key === "f" || e.key === "F" || e.key === "x" || e.key === "X") return press(cursor, true), true;
  }, !over);

  const left = flagsLeft(play);

  return (
    <div className="gx-minesweeper flex flex-col items-center gap-2 select-none" data-motion={reducedMotion ? "reduce" : "ok"}>
      <div className="gx-minesweeper-bar flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-gx-mono text-base font-bold text-gx-text" aria-label={left + " mines left to flag"}>
          <Bomb size={18} className="text-gx-bad" aria-hidden />
          <span>{left}</span>
        </div>
        <div className="gx-minesweeper-mode flex rounded-[10px] border border-gx-line p-[3px]" role="group" aria-label="Tap mode">
          <button
            type="button"
            data-gx-ms-toggle
            aria-pressed={!flagMode}
            onClick={() => setFlagMode(false)}
            className={"gx-minesweeper-modebtn " + (!flagMode ? "is-on" : "")}
          >
            <Pickaxe size={16} aria-hidden /> Dig
          </button>
          <button
            type="button"
            data-gx-ms-toggle
            aria-pressed={flagMode}
            onClick={() => setFlagMode(true)}
            className={"gx-minesweeper-modebtn " + (flagMode ? "is-on" : "")}
          >
            <Flag size={16} aria-hidden /> Flag
          </button>
        </div>
      </div>

      <div
        className="gx-minesweeper-grid grid"
        role="grid"
        aria-label="Minefield"
        onContextMenu={(e) => e.preventDefault()}
      >
        {Array.from({ length: CELLS }, (_, i) => {
          const revealed = play.revealed[i];
          const flagged = play.flags[i];
          const mine = puzzle.mines[i];
          const lost = play.status === "lost";
          const count = puzzle.counts[i];
          const showMine = lost && mine && !flagged;
          const wrongFlag = lost && flagged && !mine;
          let label = cellName(i) + ", ";
          if (revealed) label += count ? count + " mines nearby" : "empty";
          else if (flagged) label += "flagged";
          else label += "closed";
          if (lost && mine) label += ", mine";
          return (
            <button
              key={i}
              ref={(el) => {
                cells.current[i] = el;
              }}
              type="button"
              role="gridcell"
              tabIndex={i === cursor ? 0 : -1}
              aria-label={label}
              onClick={() => press(i, flagMode)}
              onContextMenu={(e) => {
                e.preventDefault();
                press(i, true);
              }}
              disabled={over && !(lost && mine)}
              className={[
                "gx-minesweeper-cell",
                revealed ? "is-open" : "is-closed",
                play.hit === i ? "is-hit" : "",
                showMine ? "is-mine" : "",
                revealed && count ? "font-gx-mono font-bold " + numberClass[count] : "",
              ].join(" ")}
            >
              {revealed && count > 0 && count}
              {!revealed && flagged && !wrongFlag && <Flag className="text-gx-accent" aria-hidden />}
              {wrongFlag && <X className="text-gx-bad" aria-hidden />}
              {(showMine || play.hit === i) && <Bomb className={play.hit === i ? "text-gx-bg" : "text-gx-bad"} aria-hidden />}
            </button>
          );
        })}
      </div>

      <p className="h-5 text-sm font-semibold text-gx-muted" role="status" aria-live="polite">
        {play.status === "won" && <span className="text-gx-good">Field cleared</span>}
        {play.status === "lost" && <span className="text-gx-bad">Boom, that was a mine</span>}
        {!over && (flagMode ? "Flag mode: tap marks a mine" : "Tap opens a square. Right-click or F flags")}
      </p>
    </div>
  );
}
