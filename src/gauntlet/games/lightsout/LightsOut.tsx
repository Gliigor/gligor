import { useRef, useState } from "react";
import { Lightbulb, LightbulbOff } from "lucide-react";
import { useCompleteOnce, useGameKeys, type GameProps } from "../../kit";
import { cells, makeBoard, toggle } from "./logic";
import "./lightsout.css";

export default function LightsOut({ seed, onComplete, reducedMotion }: GameProps) {
  const [initial] = useState(() => makeBoard(seed));
  const [board, setBoard] = useState(initial);
  const [moves, setMoves] = useState(0);
  const [cursor, setCursor] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const complete = useCompleteOnce(onComplete);
  const lit = cells.filter(i => board & (1 << i)).length;

  function press(i: number) {
    if (!board) return;
    const next = toggle(board, i);
    setBoard(next);
    setMoves(moves + 1);
    if (!next) complete({ success: true, detail: `All lamps off in ${moves + 1} presses.` }, reducedMotion ? 0 : 450);
  }

  useGameKeys(e => {
    const focused = refs.current.indexOf(e.target as HTMLButtonElement);
    if (focused < 0 && e.target !== document.body) return;
    const i = focused < 0 ? cursor : focused;
    if (e.key === "Enter" || e.key === " ") {
      if (!e.repeat) press(i);
      return true;
    }
    const destinations: Record<string, number> = {
      ArrowLeft: i % 3 ? i - 1 : i, ArrowRight: i % 3 < 2 ? i + 1 : i,
      ArrowUp: i >= 3 ? i - 3 : i, ArrowDown: i < 6 ? i + 3 : i,
    };
    if (e.key in destinations) {
      refs.current[destinations[e.key]]?.focus();
      return true;
    }
  }, !!board);

  return <div className="gx-lightsout-panel">
    <div className="gx-lightsout-count" role="status">
      {lit ? `${lit} / 9 lit` : "All lamps off"} <span>{moves} {moves === 1 ? "press" : "presses"}</span>
    </div>
    <div className="gx-lightsout-grid" role="group" aria-label="Lamp switches">
      {cells.map(i => {
        const on = !!(board & (1 << i));
        const Icon = on ? Lightbulb : LightbulbOff;
        return <button type="button" key={i} aria-label={`Row ${1 + Math.floor(i / 3)}, column ${1 + i % 3}`}
          aria-pressed={on} disabled={!board} tabIndex={i === cursor ? 0 : -1}
          ref={el => { refs.current[i] = el; }} onFocus={() => setCursor(i)} onClick={() => press(i)}>
          <Icon aria-hidden="true" />
        </button>;
      })}
    </div>
    <button type="button" className="gx-lightsout-reset" disabled={!board || !moves}
      onClick={() => { setBoard(initial); setMoves(0); refs.current[0]?.focus(); }}>Reset lamps</button>
  </div>;
}
