import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { RotateCw, Sparkles } from "lucide-react";
import { playSfx } from "@/games/audio";
import { useStageVisible } from "@/games/stageContext";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { COLORS, COLOR_NAME, playerName, type Action, type GameState } from "./engine";
import { SECTOR_ANGLE, spinsSince, wheelFor, type Sector } from "./wheel";

const paint: Record<Sector, { bg: string; ink: string; symbol: string }> = {
  lily: { bg: "#76da97", ink: "#0e4637", symbol: "M21 20L9 7C-7 20 8 44 28 35 44 27 38 1 15 4Z" },
  lotus: { bg: "#fa9cbd", ink: "#6a2048", symbol: "M20 30Q7 19 20 4 33 19 20 30M15 30Q2 28 3 12Q9 13 12 16Q11 24 15 30M25 30Q38 28 37 12Q31 13 28 16Q29 24 25 30M2 27Q8 41 20 34Q31 41 38 27Q28 34 20 32Q11 34 2 27" },
  sun: { bg: "#ffc75e", ink: "#763b11", symbol: "M20 0L24 8L34 6L32 16L40 20L32 24L34 34L24 32L20 40L16 32L6 34L8 24L0 20L8 16L6 6L16 8Z" },
  dusk: { bg: "#b594f8", ink: "#361970", symbol: "M22 3A17 17 0 1 0 37 25A15 15 0 0 1 22 3M30 4Q30 11 37 12Q30 13 30 20Q29 13 22 12Q29 11 30 4" },
  wild: { bg: "#205257", ink: "#ffeec1", symbol: "M20 1L25 13 39 15 29 24 31 38 20 31 9 38 11 24 1 15 15 13Z" },
  miss: { bg: "#204c46", ink: "#c0e0ce", symbol: "M9 5L20 16L31 5L35 9L24 20L35 31L31 35L20 24L9 35L5 31L16 20L5 9Z" },
};
const names = { ...COLOR_NAME, wild: "Wild", miss: "Miss" };

function Wheel({ wheel, spinning, settle }: {
  wheel: ReturnType<typeof wheelFor>;
  spinning: boolean;
  settle: (seq: number) => void;
}) {
  const { angle, seq, flipped, hit, slices } = wheel;
  const rotor = useRef<SVGGElement>(null);
  const rotation = useRef(0);
  const reduced = useReducedMotion();
  const visible = useStageVisible();
  const id = useId();
  const gold = `url(#${id})`;

  useEffect(() => {
    const rotate = (degrees: number) => {
      rotation.current = degrees;
      rotor.current?.setAttribute("transform", `rotate(${degrees} 260 260)`);
    };
    if (!spinning) {
      rotate(angle);
      return;
    }

    const start = rotation.current;
    const distance = 360 + ((angle - start + 360) % 360);
    const duration = reduced || !visible ? 0 : Math.max(350, 800 - 120 * flipped);
    let previous = performance.now();
    let elapsed = 0;
    let frame: number;
    const animate = (time: number) => {
      // A slow frame on a spectator's phone shouldn't skip the whole spin.
      elapsed += Math.max(0, Math.min(time - previous, 80));
      previous = time;
      const p = duration ? Math.min(1, elapsed / duration) : 1;
      const next = start + distance * (1 - (1 - p) ** 2.6);
      if (duration && Math.round(next / SECTOR_ANGLE) !== Math.round(rotation.current / SECTOR_ANGLE)) playSfx("tick");
      rotate(next);
      if (p < 1) {
        frame = requestAnimationFrame(animate);
      } else {
        if (hit && visible) playSfx("great");
        settle(seq);
      }
    };
    animate(previous);
    return () => cancelAnimationFrame(frame);
  }, [angle, flipped, hit, reduced, seq, settle, spinning, visible]);

  return (
    <svg viewBox="0 0 520 520" aria-hidden="true" className="w-44 shrink-0 overflow-visible drop-shadow-lg sm:w-56">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="#fff4bc" /><stop offset=".5" stopColor="#e7a24e" /><stop offset="1" stopColor="#ffe3a2" />
        </linearGradient>
      </defs>
      <circle cx="260" cy="260" r="235" fill="#153d36" stroke={gold} strokeWidth="6" />
      <g ref={rotor}>
        {slices.map((s, i) => (
          <g key={i} transform={`rotate(${i * SECTOR_ANGLE} 260 260)`} fill={paint[s].ink}>
            <path d="M260 260L187.49 60.79A212 212 0 0 1 332.51 60.79Z" fill={paint[s].bg} stroke="#192e29" strokeWidth="5" />
            <path d="M260 260L187.49 60.79" stroke="#ffe4a4" strokeWidth="2" />
            <path d={paint[s].symbol} transform="translate(234 76) scale(1.3)" />
            <text x="260" y="155" textAnchor="middle" fontFamily="Georgia" fontSize="26" fontWeight="bold">{names[s]}</text>
            <circle cx="260" cy="37" r="6" fill={gold} transform="rotate(20 260 260)" />
          </g>
        ))}
      </g>
      <g transform="translate(260 260)">
        <circle r="84" fill="#0b2828" stroke={gold} strokeWidth="7" />
        {[-72, 72, -39, 39, 0].map((a) => (
          <path key={a} d="M0 7Q-35 -10 0 -48Q35 -10 0 7Z" transform={`rotate(${a})`} stroke="#ca9957" strokeWidth="2" fill="#ffdea0" />
        ))}
        <path d="M0 9Q-40 24 -52 -4Q-18 -12 0 9Q20 -11 52 -4Q39 24 0 9Z" fill="#eab064" />
        <path d="M0 -18Q25 0 0 14Q-25 0 0 -18Z" fill="#fff7d0" />
        <text y="49" textAnchor="middle" fontSize="24" fontWeight="bold" fill="#ffeaae">{flipped ? `#${flipped}` : "PEPO"}</text>
        {hit && !spinning && (
          <g className="hidden motion-safe:block motion-safe:animate-ping [animation-iteration-count:1] [animation-fill-mode:forwards]">
            <circle r="88" fill="none" stroke="#fff1ac" strokeWidth="5" />
            {Array.from({ length: 10 }, (_, i) => (
              <path key={i} transform={`rotate(${18 + i * 36}) translate(0 -${i % 2 ? 112 : 139})`}
                fill="#fff8c3" stroke="#d69a38" strokeWidth="2" d="M0 -19Q3 -3 14 0Q3 3 0 19Q-3 3 -14 0Q-3 -3 0 -19Z" />
            ))}
          </g>
        )}
      </g>
      <path fill={gold} stroke="#754821" strokeWidth="2" d="M237 23Q260 -9 283 23L260 74Z" />
      <path d="M247 28L260 54 273 28Z" fill="#974529" />
      <circle cx="260" cy="24" r="9" fill="#16382f" stroke="#ffe6ad" strokeWidth="3" />
    </svg>
  );
}

export function Roulette({ game, me, act, paused }: { paused: boolean; game: GameState; me: string; act: (action: Action) => void }) {
  const wheel = wheelFor(game, me);
  const active = !!game.roulette;
  const last = useRef(active && wheel.seq ? wheel.seq - 1 : game.took?.seq ?? 0);
  const [queue, setQueue] = useState<ReturnType<typeof wheelFor>[]>([]);
  const [settled, settle] = useState<number>();
  const [pending, setPending] = useState(false);
  const shown = queue[0] ?? wheel;
  const { victim, target, flipped, result, hit, seq } = shown;
  const spinning = !!queue.length && seq !== settled;
  const mine = victim === me;

  // Keep a snapshot of each spin until it lands. A fast bot, another
  // player's draw or an unrelated table update must not replace it.
  useLayoutEffect(() => {
    const spins = spinsSince(game, me, last.current);
    last.current = game.took?.seq ?? 0;
    if (spins.length) setQueue((q) => [...q, ...spins]);
  }, [game, me]);

  useEffect(() => {
    if (!queue.length || spinning) return;
    const advance = () => setQueue((q) => q.slice(1));
    if (active || queue.length > 1) return advance();
    const timer = setTimeout(advance, 1400);
    return () => clearTimeout(timer);
  }, [active, queue, spinning]);

  // Wait for the host before accepting another tap. Allow retry after a dropped request.
  useEffect(() => setPending(false), [wheel.seq, wheel.target, active]);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setPending(false), 3000);
    return () => clearTimeout(timer);
  }, [pending]);
  function send(action: Action) {
    setPending(true);
    act(action);
  }

  if (!active && !queue.length) return null;
  const name = playerName(game, victim);
  const status = !target ? (mine ? "Pick a colour to chase" : `${name} is picking a colour…`)
    : spinning ? `Spinning · Draw ${flipped}`
    : hit ? `${mine ? "You" : name} hit ${names[target]}!`
    : !active ? "Miss · Knocked out"
    : result ? `${mine ? names[result] + " · " : ""}Miss on draw ${flipped}`
    : mine ? "Keep every card you draw" : `${name} is ready to spin`;

  return (
    <section aria-label="Pepe Roulette" className="mt-3 flex flex-col items-center justify-center rounded-2xl border border-[#ecc977]/50 bg-gradient-to-br from-[#143831] to-[#061d1b] p-3 text-center text-sm text-[#fff1c4] sm:flex-row sm:gap-7">
      <Wheel wheel={shown} spinning={spinning} settle={settle} />
      <div className="w-full max-w-60">
        <h3 className="font-serif text-xl font-bold">Pepe Roulette</h3>
        {target && (
          <div className="mt-1 text-xs font-semibold uppercase tracking-wider text-[#b6d5c3]">
            Target <span style={{ color: paint[target].bg }}>✦ {names[target]}</span>
          </div>
        )}
        <p role="status" className="my-2 flex items-center justify-center gap-1 text-sm">
          {hit && !spinning && <Sparkles size={18} className="text-amber-300" />}
          {status}
        </p>
        {active && mine && wheel.victim === me && wheel.seq === seq && (!target ? (
          <div className="grid grid-cols-2 gap-2">
            {COLORS.map((c) => (
              <button key={c} disabled={paused || pending} className="rounded-xl py-2.5 font-bold active:scale-95 disabled:opacity-60"
                style={{ background: paint[c].bg, color: paint[c].ink }} onClick={() => send({ type: "roulette", color: c })}>
                {names[c]}
              </button>
            ))}
          </div>
        ) : (
          <button disabled={paused || pending || spinning} onClick={() => send({ type: "draw" })}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#ffe8ad] to-[#eeb453] py-3 font-extrabold text-[#382711] shadow-lg active:scale-95 disabled:opacity-60">
            <RotateCw size={18} /> Draw &amp; spin
          </button>
        ))}
      </div>
    </section>
  );
}
