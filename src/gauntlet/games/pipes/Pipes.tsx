import { useEffect, useRef, useState } from "react";
import { Droplet, Waves } from "lucide-react";
import { type GameProps, useCompleteOnce, useGameKeys } from "../../kit";
import { generatePuzzle, ports, rotate, SIDE, trace } from "./logic";
import "./pipes.css";

const directions = ["north", "east", "south", "west"];
const walls = ["20 0", "40 20", "20 40", "0 20"];

export default function Pipes({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const [puzzle] = useState(() => generatePuzzle(seed));
  const [board, setBoard] = useState(puzzle.board);
  const [cursor, setCursor] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const wet = trace(board, puzzle.source);
  const won = wet.size === board.length && wet.has(puzzle.destination);
  const complete = useCompleteOnce(onComplete);
  const progress = useRef(onProgress);
  progress.current = onProgress;
  useEffect(() => { progress.current?.(wet.size / board.length); }, [wet.size, board.length]);
  useEffect(() => {
    if (won) complete({ success: true, detail: "The spring feeds the pool." }, 700);
  }, [won, complete]);

  function turn(i: number) {
    if (won || i === puzzle.source || i === puzzle.destination) return;
    setBoard(prev => prev.map((m, j) => j === i ? rotate(m) : m));
  }
  useGameKeys(e => {
    const moves: Record<string, number> = {
      ArrowUp: cursor >= SIDE ? cursor - SIDE : cursor,
      ArrowDown: cursor < board.length - SIDE ? cursor + SIDE : cursor,
      ArrowLeft: cursor % SIDE ? cursor - 1 : cursor,
      ArrowRight: cursor % SIDE < SIDE - 1 ? cursor + 1 : cursor,
    };
    if (moves[e.key] !== undefined && Object.prototype.hasOwnProperty.call(moves, e.key)) {
      buttons.current[moves[e.key]]?.focus();
      return true;
    }
    if (e.key === "Enter" || e.key === " ") {
      if (!e.repeat) turn(cursor);
      return true;
    }
  });

  return <div className="gx-pipes-wrap" data-motion={!reducedMotion}>
    <div className="gx-pipes-key"><span><Droplet />Spring</span><b>{wet.size} / {board.length}</b><span><Waves />Pool</span></div>
    <div className="gx-pipes-board" role="group" aria-label="Aqueduct">
      {board.map((mask, i) => {
        const terminal = i === puzzle.source ? "Spring" : i === puzzle.destination ? "Pool" : "";
        const open = directions.filter((_, d) => mask & ports[d]);
        const path = open.length === 1 ? `M${walls[directions.indexOf(open[0])]} L20 20` :
          `M${walls[directions.indexOf(open[0])]} Q20 20 ${walls[directions.indexOf(open[1])]}`;
        return <button key={i} type="button" className="gx-pipes-cell" data-wet={wet.has(i)} data-terminal={terminal || undefined}
          ref={el => { buttons.current[i] = el; }} tabIndex={i === cursor ? 0 : -1}
          aria-label={`Row ${1 + Math.floor(i / SIDE)}, column ${1 + i % SIDE}: ${terminal ? `${terminal}, fixed` : "pipe"}, ${open.join(" and ")}, ${wet.has(i) ? "flowing" : "dry"}`}
          onFocus={() => setCursor(i)} onClick={() => { setCursor(i); turn(i); }}>
          <svg viewBox="0 0 40 40" aria-hidden="true"><path d={path} className="gx-pipes-rim" /><path d={path} className="gx-pipes-channel" /></svg>
          {terminal && <span>{terminal === "Spring" ? <Droplet /> : <Waves />}</span>}
        </button>;
      })}
    </div>
    <div className="gx-pipes-caption">{won ? "Pool replenished" : "One continuous stream · no unused pipes"}</div>
  </div>;
}
