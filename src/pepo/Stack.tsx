import { useEffect, useLayoutEffect, useRef } from "react";
import { playSfx } from "@/games/audio";
import { useStageVisible } from "@/games/stageContext";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { PepoBack } from "./Card";
import { GameState, MERCY } from "./engine";
import { stackPreview } from "./stackPreview";
import "./stack.css";

function FusePile({ total }: { total: number }) {
  const depth = Math.min(11, Math.ceil(total / 2));
  return (
    <div className="pepo-pile" aria-hidden>
      {Array.from({ length: depth }, (_, i) => (
        <i key={i} style={{ transform: `translateY(${-2 * i}px) rotate(${i % 2 ? 4 : -4}deg)` }} />
      ))}
      <b style={{ bottom: depth * 2 }}>
        +{total}
        <svg viewBox="0 0 64 32" className="absolute -top-6 left-1 w-16" fill="none">
          <path d="M16 26C13 5 36 29 39 10" stroke="#4b2312" strokeWidth="6" />
          <path d="M16 26C13 5 36 29 39 10" stroke="#ffd88a" strokeWidth="4" strokeDasharray="3 2" />
          <g className="pepo-fuse">
            <path d="M39 0l2 7 9-3-6 7 9 5-11-1 1 8-5-7-7 5 3-8-9-1 10-3-3-7 6 5Z" fill="#ff9d28" />
            <circle cx="39" cy="11" r="4" fill="#fffada" />
          </g>
        </svg>
      </b>
    </div>
  );
}

export function StackWarning({ v, me }: { v: GameState; me: string }) {
  const visible = useStageVisible();
  const target = v.players.find((p) => p.id === v.turn)!;
  const { total, min, finishers } = v.stack!;
  const returned = finishers?.includes(target.id);
  const { chain, projected, out, heat } = stackPreview(total, target.count, v);
  useEffect(() => {
    if (!visible) return;
    // A short accelerating rattle per play. The fuse isn't a turn clock.
    playSfx("tick");
    const sounds = Array.from({ length: heat }, (_, i) =>
      setTimeout(() => playSfx(i === heat - 1 ? "tock" : "tick"), (i + 1) * (170 - 35 * heat)),
    );
    return () => sounds.forEach(clearTimeout);
  }, [total, heat, visible]);

  return (
    <div className="pepo-stack" data-heat={heat} role="status">
      <FusePile total={total} />
      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-[#fff7dc] sm:text-base">
          {total} cards for {target.id === me ? "you" : target.name}
        </p>
        <p className="text-xs text-[#ffdfba]">{returned ? "No cards left to counter" : `Stack +${min} or higher to pass`}</p>
        <p className="mt-1 text-xs font-bold text-[#fff5d4]">
          If taken · {target.count} → {projected}/{MERCY}
          {out && <strong className="ml-1.5 rounded bg-[#ffd897] px-1 text-[#671213]">OUT</strong>}
        </p>
        {finishers?.length ? (
          <p className="mt-1 text-xs text-[#ffd897]">
            {returned ? "Final card · The stack came back." : "Final card · No win yet. The stack can come back."}
          </p>
        ) : null}
      </div>
      {chain.length > 1 && (
        <div className="pepo-chain" aria-label="Stacked draw cards">
          {chain.length > 4 && "…"}
          {chain.slice(-4).map((n, i) => <b key={i}>+{n}</b>)}
        </div>
      )}
    </div>
  );
}

/** Fan the face-down cards outwards, then sweep them into the actual recipient's seat. */
export function StackBurst({ by, n, label }: { by: string; n: number; label: string }) {
  const origin = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  useLayoutEffect(() => {
    const node = origin.current;
    const target = Array.from(document.querySelectorAll<HTMLElement>("[data-pepo-seat]")).find((el) => el.dataset.pepoSeat === by);
    if (still || !node || !target || !node.animate) return;
    const start = node.getBoundingClientRect();
    const end = target.getBoundingClientRect();
    const dx = end.left + end.width / 2 - start.left;
    const dy = end.top + Math.min(52, end.height / 2) - start.top;
    const cards = Array.from(node.children).map((card, i) => {
      const angle = (i / node.childElementCount) * 2 * Math.PI;
      const r = 55 + 14 * (i % 4);
      return card.animate([
        { transform: "scale(.3)", opacity: 0 },
        { transform: `translate(${r * Math.cos(angle)}px,${r * Math.sin(angle)}px) rotate(${angle * 48}deg)`, opacity: 1, offset: 0.33 },
        { transform: `translate(${dx}px,${dy}px) rotate(360deg) scale(.5)`, opacity: 0 },
      ], { duration: 650, delay: i * 14, easing: "ease-in-out", fill: "both" });
    });
    return () => cards.forEach((card) => card.cancel());
  }, [by, n, still]);

  return (
    <div className="pepo-hit" role="status">
      {!still && (
        <div ref={origin} className="absolute left-1/2 top-1/2" aria-hidden>
          {Array.from({ length: Math.min(18, n) }, (_, i) => (
            <span key={i} className="absolute -left-[11px] -top-4"><PepoBack size="xs" /></span>
          ))}
        </div>
      )}
      <b>{label} {n}!</b>
    </div>
  );
}
