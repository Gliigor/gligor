import { useEffect, useRef, useState, type ComponentType } from "react";
import {
  Bird,
  Clover,
  Droplet,
  Feather,
  Fish,
  Flower2,
  Leaf,
  Moon,
  Rabbit,
  Shell,
  Snail,
  Sprout,
  Squirrel,
  TreePine,
  Turtle,
  Waves,
} from "lucide-react";
import type { GameProps } from "../../contract";
import { useCompleteOnce, useGameKeys } from "../../kit";
import {
  COLS,
  MISMATCH_MS,
  PAIRS,
  type SymbolId,
  flip,
  hideMismatch,
  isFaceUp,
  isMismatch,
  isSolved,
  moveCursor,
  newGame,
  pairsFound,
} from "./logic";
import "./pairs.css";

type Tone = "good" | "water" | "accent" | "warn" | "bad" | "text";

const LOOK: Record<SymbolId, { Icon: ComponentType<{ size?: number | string; strokeWidth?: number }>; name: string; tone: Tone }> = {
  pine: { Icon: TreePine, name: "Pine", tone: "good" },
  leaf: { Icon: Leaf, name: "Leaf", tone: "warn" },
  sprout: { Icon: Sprout, name: "Sprout", tone: "good" },
  clover: { Icon: Clover, name: "Clover", tone: "good" },
  fish: { Icon: Fish, name: "Fish", tone: "water" },
  droplet: { Icon: Droplet, name: "Droplet", tone: "water" },
  waves: { Icon: Waves, name: "Waves", tone: "water" },
  shell: { Icon: Shell, name: "Shell", tone: "bad" },
  bird: { Icon: Bird, name: "Bird", tone: "accent" },
  feather: { Icon: Feather, name: "Feather", tone: "text" },
  snail: { Icon: Snail, name: "Snail", tone: "warn" },
  squirrel: { Icon: Squirrel, name: "Squirrel", tone: "bad" },
  rabbit: { Icon: Rabbit, name: "Rabbit", tone: "text" },
  turtle: { Icon: Turtle, name: "Turtle", tone: "good" },
  moon: { Icon: Moon, name: "Moon", tone: "accent" },
  flower: { Icon: Flower2, name: "Flower", tone: "bad" },
};

export default function Pairs({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const [state, setState] = useState(() => newGame(seed));
  const [cursor, setCursor] = useState(0);
  const complete = useCompleteOnce(onComplete);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const solved = isSolved(state);
  const found = pairsFound(state);
  const mismatch = isMismatch(state);

  useEffect(() => {
    if (!mismatch) return;
    const t = setTimeout(() => setState(hideMismatch), MISMATCH_MS);
    return () => clearTimeout(t);
  }, [mismatch, state.open]);

  const act = (i: number) => {
    setCursor(i);
    if (solved) return;
    const next = flip(state, i);
    if (next === state) return;
    setState(next);
    const nextFound = pairsFound(next);
    if (nextFound === found) return;
    onProgress?.(nextFound / PAIRS);
    if (isSolved(next)) complete({ success: true }, reducedMotion ? 400 : 800);
  };

  const focusCell = (i: number) => {
    setCursor(i);
    cells.current[i]?.focus();
  };

  useGameKeys((e) => {
    if (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End") {
      focusCell(moveCursor(cursor, e.key));
      return true;
    }
    if (e.key === "Enter" || e.key === " ") {
      act(cursor);
      cells.current[cursor]?.focus();
      return true;
    }
  }, !solved);

  return (
    <div className="gx-pairs flex flex-col items-center gap-3 select-none" data-motion={reducedMotion ? "reduce" : "ok"}>
      <div className="gx-pairs-board" role="group" aria-label="Cards">
        {state.cards.map((sym, i) => {
          const up = isFaceUp(state, i);
          const matched = state.matched[i];
          const wrong = mismatch && state.open.includes(i);
          const { Icon, name, tone } = LOOK[sym];
          const where = `Row ${Math.floor(i / COLS) + 1}, column ${(i % COLS) + 1}`;
          return (
            <button
              key={i}
              ref={(el) => (cells.current[i] = el)}
              type="button"
              className="gx-pairs-card"
              data-up={up ? "true" : "false"}
              data-matched={matched ? "true" : undefined}
              data-wrong={wrong ? "true" : undefined}
              tabIndex={i === cursor ? 0 : -1}
              aria-label={`${where}: ${up ? name : "hidden"}${matched ? ", matched" : ""}`}
              onFocus={() => setCursor(i)}
              onClick={() => act(i)}
            >
              <span className="gx-pairs-inner" aria-hidden="true">
                <span className="gx-pairs-face gx-pairs-back">
                  <span className="gx-pairs-dot" />
                </span>
                <span className="gx-pairs-face gx-pairs-front" style={{ color: `rgb(var(--gx-${tone}))` }}>
                  <Icon size="52%" strokeWidth={1.9} />
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <p className="flex h-5 gap-4 text-sm font-semibold text-gx-muted" role="status" aria-live="polite">
        <span>
          Pairs <span className="font-gx-mono text-gx-text">{found}/{PAIRS}</span>
        </span>
        <span>
          Turns <span className="font-gx-mono text-gx-text">{state.moves}</span>
        </span>
      </p>
    </div>
  );
}
