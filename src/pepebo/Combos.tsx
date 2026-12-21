import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { Card } from "./Card";
import { Play, WILD } from "./engine";

const source = { hand: "Hand", stock: "Stock", discard: "Discard" };

/** Show the latest play without scrolling the page or snapping back on a chat update. */
function Plays({ plays }: { plays: Play[] }) {
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (rail.current) rail.current.scrollLeft = rail.current.scrollWidth;
  }, [plays.length]);

  return (
    <div ref={rail} className="flex min-w-0 gap-2 overflow-x-auto px-1 py-1">
      {plays.map(({ from, to, card, value }, i) => {
        const stock = from === "stock";
        const label = `${source[from]} · ${card === WILD ? "wild as " : ""}${value} on pile ${to + 1}`;
        return (
          <span key={i} role="img" aria-label={label} title={label}
            className="frog-land flex shrink-0 flex-col items-center gap-1">
            <Card card={card} as={value} size="xs" className={stock ? "ring-2 ring-[#f5d37a]" : ""} />
            <span className={`rounded px-1 text-[10px] font-bold leading-[14px] ${stock ? "bg-[#f5d37a] text-[#1b1604]" : "text-[#cfe0c4]"}`}>
              {source[from]}
            </span>
          </span>
        );
      })}
    </div>
  );
}

export function TurnStrip({ plays }: { plays: Play[] }) {
  return (
    <div className="mt-3 flex min-h-[76px] items-center gap-3 rounded-2xl bg-black/25 px-3">
      <div className="shrink-0 text-left text-xs">
        <p className="font-bold text-[#f5d37a]">This turn</p>
        <p className="tabular-nums text-[#cfe0c4]">{plays.length} {plays.length === 1 ? "card" : "cards"}</p>
      </div>
      {plays.length ? <Plays plays={plays} /> : (
        <p className="border-l border-white/15 pl-3 text-xs text-[#a9c7a0]">
          Play a hand or discard card, then a stock card for a combo.
        </p>
      )}
    </div>
  );
}

export function BestCombo({ name, plays }: { name: string; plays: Play[] }) {
  const reduce = useReducedMotion();
  const [count, setCount] = useState(reduce ? plays.length : 1);
  const replaying = !reduce && count < plays.length;

  useEffect(() => {
    if (!replaying) return;
    const timer = setTimeout(() => setCount(count + 1), 420);
    return () => clearTimeout(timer);
  }, [count, replaying]);

  return (
    <section className="mt-3 rounded-xl border border-[#f5d37a]/25 bg-[#f5d37a]/5 p-2 text-left">
      <div className="mb-1 flex items-center justify-between gap-1">
        <div className="min-w-0 pl-1">
          <h3 className="text-sm font-bold text-[#f5d37a]">Longest combo</h3>
          <p className="truncate text-xs text-[#cfe0c4]">{name} · {plays.length} cards</p>
        </div>
        {!reduce && (
          <button type="button" className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-bold text-[#fff1c4] hover:bg-white/10"
            onClick={() => setCount(replaying ? plays.length : 1)}>
            {!replaying && <RotateCcw aria-hidden size={14} />}
            {replaying ? "Skip" : "Replay"}
          </button>
        )}
      </div>
      <Plays plays={replaying ? plays.slice(0, count) : plays} />
    </section>
  );
}
