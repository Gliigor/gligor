import { CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useStageVisible } from "@/games/stageContext";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { FrogHead } from "@/pepudo/Die";
import { PepoBack, PepoCard } from "./Card";
import { active, GameState, playerName, seatAfter } from "./engine";
import "./transfers.css";

type Point = { x: number; y: number };
type Move = NonNullable<GameState["transfer"]>;

function sceneFor(v: GameState, move: Move, me: string, layer: HTMLDivElement) {
  const box = layer.getBoundingClientRect();
  const center = (element: Element) => {
    const rect = element.getBoundingClientRect();
    return { x: rect.left - box.left + rect.width / 2, y: rect.top - box.top + Math.min(80, rect.height / 2) };
  };
  const seats = new Map<string, Point>();
  document.querySelectorAll<HTMLElement>("[data-pepo-seat]").forEach((el) => seats.set(el.dataset.pepoSeat!, center(el)));
  const discard = document.querySelector("[data-pepo-discard]");
  const pile = discard ? center(discard) : { x: box.width / 2, y: box.height / 2 };
  const origin = { x: box.width / 2, y: pile.y };
  const from = seats.get(move.by) ?? origin;
  const by = playerName(v, move.by);
  if (move.kind === "dump") {
    // Only publicly discarded cards can ever fly face up.
    return { ...move, from, pile, cards: v.discard.slice(-move.count), text: `${by} dumped ${move.count} card${move.count === 1 ? "" : "s"}` };
  }
  if (move.kind === "swap") {
    const target = seats.get(move.target) ?? origin;
    return { ...move, from, target, text: `${by} swapped hands with ${playerName(v, move.target)}` };
  }
  // Everyone sees their own seat at the bottom, even when the game is viewed by a guest.
  const players = active(v);
  const first = Math.max(0, players.findIndex((p) => p.id === me));
  const hands = [...players.slice(first), ...players.slice(0, first)].map(({ id }) => ({
    id,
    start: seats.get(id) ?? origin,
    end: seats.get(seatAfter(v, id)) ?? origin,
  }));
  return { ...move, origin, hands, dir: v.dir, text: `Hands passed ${v.dir === 1 ? "clockwise" : "counterclockwise"}` };
}

type Scene = ReturnType<typeof sceneFor>;
const position = (p: Point) => ({ left: p.x, top: p.y });
const flight = (start: Point, mid: Point, end: Point, angle: number): CSSProperties =>
  ({
    ...position(start),
    "--mx": `${mid.x - start.x}px`,
    "--my": `${mid.y - start.y}px`,
    "--dx": `${end.x - start.x}px`,
    "--dy": `${end.y - start.y}px`,
    "--tilt": `${angle}deg`,
  }) as CSSProperties;

const Hand = () => (
  <>
    <span className="absolute -left-2 -rotate-12"><PepoBack size="sm" /></span>
    <span className="absolute left-1 rotate-6"><PepoBack size="sm" /></span>
  </>
);

function Swap({ scene: { from, target } }: { scene: Extract<Scene, { kind: "swap" }> }) {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const distance = Math.hypot(dx, dy) || 1;
  const mid = { x: from.x + dx / 2, y: from.y + dy / 2 };
  const arc = { x: mid.x - (dy / distance) * 65, y: mid.y + (dx / distance) * 65 };
  return (
    <>
      <div className="pepo-flight" style={flight(from, arc, target, -26)}><Hand /></div>
      <div className="pepo-grab" style={position(from)}><FrogHead size={68} /></div>
      <div className="absolute" style={{ ...position(from), transform: `rotate(${Math.atan2(dy, dx)}rad)` }}>
        <div className="pepo-tongue" style={{ width: distance }} />
      </div>
      <div className="pepo-flight pepo-reel" style={flight(target, mid, from, 16)}><Hand /></div>
    </>
  );
}

function Whirlpool({ scene: { origin, hands, dir } }: { scene: Extract<Scene, { kind: "pass" }> }) {
  return (
    <>
      <svg width="158" height="158" viewBox="-80 -80 160 160" className="pepo-whirl" style={{ ...position(origin), animationDirection: dir === 1 ? "normal" : "reverse" }}>
        <circle r="65" fill="#0c5758" opacity=".7" />
        {[0, 120, 240].map((a) => (
          <g key={a} transform={`rotate(${a}) scale(1 ${dir})`}>
            <path d="M-68,-14 C-49,-95 67,-63 48,15 C56,-54 -45,-71 -68,-14" fill="#8ff8e7" />
            <path d="M-38,-13 C-21,-57 41,-29 25,6 C30,-30 -22,-38 -38,-13" fill="#ffeab0" />
            <circle cx="-62" cy="-37" r="3" fill="white" />
          </g>
        ))}
      </svg>
      {hands.map(({ id, start, end }, i) => {
        const a = ((i + dir / 2) * Math.PI * 2) / hands.length + Math.PI / 2;
        const mid = { x: origin.x + 70 * Math.cos(a), y: origin.y + 56 * Math.sin(a) };
        return <div key={id} className="pepo-flight" style={flight(start, mid, end, 36 * dir)}><Hand /></div>;
      })}
    </>
  );
}

function Dump({ scene: { from, pile, cards } }: { scene: Extract<Scene, { kind: "dump" }> }) {
  return cards.map((card, i) => {
    const spread = (i - (cards.length - 1) / 2) * Math.min(34, 160 / cards.length);
    const mid = { x: (from.x + pile.x) / 2 + spread, y: (from.y + pile.y) / 2 - 25 };
    return (
      <div key={card.id} className="pepo-flight pepo-dump"
        style={{ ...flight(from, mid, pile, spread * 0.55), animationDelay: `${i * Math.min(54, 300 / cards.length)}ms` }}>
        <PepoCard card={card} size="sm" />
      </div>
    );
  });
}

/** Anchor effects to the rendered seats so every client sees the same move from their side. */
export function HandTransfers({ v, me }: { v: GameState; me: string }) {
  const layer = useRef<HTMLDivElement>(null);
  const last = useRef<number>();
  const [queue, setQueue] = useState<Scene[]>([]);
  const scene = queue[0];
  const visible = useStageVisible();
  const reduced = useReducedMotion();
  useLayoutEffect(() => setQueue([]), [v.round, visible]);

  useLayoutEffect(() => {
    const move = v.transfer;
    if (!move || move.seq === last.current) return;
    last.current = move.seq;
    if (visible && layer.current) {
      // Capture the seats and public cards now. The next play may replace
      // the discard or move the hands again before this animation finishes.
      const next = sceneFor(v, move, me, layer.current);
      setQueue((q) => [...q, next]);
    }
  }, [v, me, visible]);

  // Start the reading time on a rendered frame. A slow client may not have
  // painted at all by the time a timer scheduled on receipt would fire.
  useEffect(() => {
    if (!scene) return;
    let timer: number;
    let cancelled = false;
    const frame = requestAnimationFrame(() => {
      const flights = layer.current?.getAnimations?.({ subtree: true }) ?? [];
      const label = new Promise<void>((resolve) => { timer = window.setTimeout(resolve, 1100); });
      void Promise.allSettled([label, ...flights.map((a) => a.finished)]).then(() => {
        if (!cancelled) setQueue((q) => q.slice(1));
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [scene]);

  const show = visible && scene;
  return (
    <div ref={layer} className="pointer-events-none absolute inset-0 z-30" role="status">
      <span className="sr-only">{show && scene.text}</span>
      {show && (
        <div key={scene.seq} aria-hidden>
          {!reduced && (scene.kind === "swap" ? <Swap scene={scene} /> : scene.kind === "pass" ? <Whirlpool scene={scene} /> : <Dump scene={scene} />)}
          <div className="pepo-transfer-label">
            {scene.kind === "dump" ? <>Dump All <b>×{scene.count}</b></> : scene.kind === "pass" ? `${scene.dir === 1 ? "↻" : "↺"} Pass hands` : "7 · Hand swap"}
          </div>
        </div>
      )}
    </div>
  );
}
