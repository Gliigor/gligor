import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { playSfx } from "@/games/audio";
import { useStageVisible } from "@/games/stageContext";
import { PepoBack } from "./Card";
import { playerName, type GameState } from "./engine";
import "./lily-cannon.css";

type Blast = { by: string; n: number; id: string; rapid: boolean };
type Props = {
  game: GameState;
  me: string;
  label: string;
  disabled: boolean;
  fire: () => void;
};

// The host resolves an entire Splash at once. Drain the animation independently
// so chat snapshots, fast turns and double shots don't interrupt a volley.
function useVolleys(shot: GameState["shot"]) {
  const visible = useStageVisible();
  const last = useRef(shot?.seq);
  const [queue, setQueue] = useState<Blast[]>([]);
  useEffect(() => {
    if (!visible || !shot) {
      last.current = shot?.seq;
      setQueue([]);
      return;
    }
    if (last.current === shot.seq) return;
    last.current = shot.seq;
    const hits = shot.targets ?? [shot]; // hosts running an older build
    setQueue((q) => [...q, ...hits.map(({ by, n }, i) => ({ by, n, id: `${shot.seq}-${i}`, rapid: i < hits.length - 1 }))]);
  }, [shot, visible]);

  const blast = queue[0];
  useEffect(() => {
    if (!blast) return;
    const sound = window.setTimeout(() => playSfx(blast.n === 0 ? "pick" : blast.n >= 4 && !blast.rapid ? "blunder" : "card"), 130);
    const timer = window.setTimeout(() => setQueue((q) => q.slice(1)), blast.rapid ? 560 : 980);
    return () => {
      clearTimeout(sound);
      clearTimeout(timer);
    };
  }, [blast]);
  return blast;
}

/** A brass launcher on a floating lily pad. The spring and handle travel together. */
function Launcher({ pressure, shotId }: { pressure: number; shotId?: string }) {
  const id = useId();
  const brass = `url(#${id}brass)`;
  const green = `url(#${id}green)`;
  return (
    <svg viewBox="-60 -50 120 100" width="120" height="100" aria-hidden className="lily-art">
      <defs>
        <linearGradient id={id + "brass"}>
          <stop stopColor="#aa5925" /><stop offset=".28" stopColor="#ffd46d" />
          <stop offset=".46" stopColor="#fff4be" /><stop offset=".76" stopColor="#efa93e" /><stop offset="1" stopColor="#99461b" />
        </linearGradient>
        <linearGradient id={id + "green"}>
          <stop stopColor="#0f4937" /><stop offset=".27" stopColor="#32b279" />
          <stop offset=".42" stopColor="#85ef9b" /><stop offset=".7" stopColor="#168c63" /><stop offset="1" stopColor="#093b34" />
        </linearGradient>
      </defs>
      <ellipse cy="25" rx="46" ry="16" fill="#061711" stroke="#498474" strokeWidth="1.3" />
      <path d="M-47 17C-54 -14 48 -20 47 13Q47 21 35 26L9 17L24 31Q-36 42 -47 17Z" fill="#237948" stroke="#8acb64" strokeWidth="2" />
      <path d="M-41 16L-8 10L-31 28M38 12L12 10" fill="none" stroke="#75b760" strokeWidth="2" />
      <circle r="29" cy="3" fill="#062820" stroke="#08201a" strokeWidth="4" />
      <circle r="26" cy="3" fill="#193328" stroke={brass} strokeWidth="5" />
      <g className="lily-aim">
        <g key={shotId} className={shotId ? "lily-recoil" : undefined}>
          <g transform={`translate(0 ${pressure * 10})`} stroke="#131f16" strokeWidth="1.8">
            <rect x="-13" y="-37" width="26" height="45" rx="8" fill={green} />
            <rect x="-16" y="-24" width="32" height="6" rx="2" fill={brass} />
            <rect x="-19" y="-39" width="38" height="11" rx="3" fill={brass} />
            <ellipse cy="-39" rx="18" ry="6.5" fill="#e59537" stroke="#ffe399" />
            <ellipse cy="-39" rx="13" ry="4" fill="#081512" />
            <path d="M-7 -12L0 -16L7 -12" fill="none" stroke="#ffec9e" strokeWidth="2" />
          </g>
          <path d="M0 9V33" stroke="#321b11" strokeWidth="9" />
          <path d="M-5 13L5 16L-5 19L5 22L-5 25L5 28" stroke="#eed593" strokeWidth="2.7" strokeLinejoin="round" fill="none"
            transform={`translate(0 ${-pressure * 7}) scale(1 ${1 + pressure * .5})`} />
          <rect x="-13" y={26 + pressure * 10} width="26" height="9" rx="4" fill={brass} stroke="#321b11" strokeWidth="2" />
        </g>
      </g>
      <g stroke="#143929" strokeWidth="2">
        <path d="M-19 3C-27 -7 -12 -16 -6 -6H6C12 -16 27 -7 19 3Q26 19 0 20Q-26 19 -19 3Z" fill="#82c956" />
        <ellipse cy="11" rx="16" ry="7" fill="#e8ed94" stroke="none" />
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(${side * 13} -2)`}>
            <circle r="5.6" fill="#fffddd" /><circle r="2.7" fill="#102e22" stroke="none" /><circle cx="-1" cy="-1" r="1" fill="white" stroke="none" />
          </g>
        ))}
        <path d={pressure > .5 ? "M-4 10Q0 4 4 10Q0 17 -4 10Z" : "M-10 7Q0 15 10 7"} fill={pressure > .5 ? "#a84328" : "none"} strokeLinecap="round" />
      </g>
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} x="39" y="-4" rx="2" width="9" height="5" transform={`rotate(${-17 - i * 13})`}
              fill={pressure * 5 > i ? (i === 4 ? "#ff7d45" : "#ffdb65") : "#4f8371"} />
          ))}
        </g>
      ))}
    </svg>
  );
}

export function LilyCannon({ game, me, label, disabled, fire }: Props) {
  const blast = useVolleys(game.shot);
  const origin = useRef<HTMLSpanElement>(null);
  const pull = useRef<{ y: number; pointer: number } | null>(null);
  const [pressure, setPressure] = useState(0);
  const [aim, setAim] = useState({ angle: 22, x: 0, y: 0 });

  useLayoutEffect(() => {
    if (!blast || !origin.current) return;
    const table = origin.current.closest("[data-cannon-table]");
    const seat = Array.from(table?.querySelectorAll<HTMLElement>("[data-pepo-seat]") ?? [])
      .find((el) => el.dataset.pepoSeat === blast.by);
    if (!seat) return;
    const start = origin.current.getBoundingClientRect();
    const end = seat.getBoundingClientRect();
    const x = end.left + end.width / 2 - start.left - start.width / 2;
    const y = end.top + (blast.by === me ? 18 : end.height / 2) - start.top - start.height / 2;
    setAim({ angle: Math.atan2(x, -y) * 180 / Math.PI, x, y });
  }, [blast, me]);

  const reset = () => {
    pull.current = null;
    setPressure(0);
  };
  useEffect(() => { if (disabled) reset(); }, [disabled]);

  // Pressure is purely tactile. The same draw action handles a tap, a
  // captured pointer release outside the button, and native keyboard clicks.
  const style = {
    "--aim": `${blast ? aim.angle : pressure ? 0 : 22}deg`,
    "--range": `${-Math.hypot(aim.x, aim.y)}px`,
  } as CSSProperties;
  const name = blast?.by === me ? "You" : playerName(game, blast?.by ?? null);
  return (
    <div className="lily-cannon" style={style}>
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        onClick={fire}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pull.current = { y: e.clientY, pointer: e.pointerId };
          setPressure(.1);
          playSfx("pick");
        }}
        onPointerMove={(e) => {
          if (pull.current?.pointer !== e.pointerId) return;
          const next = Math.min(1, Math.max(.1, .1 + (e.clientY - pull.current.y) / 65));
          if (Math.ceil(next * 5) > Math.ceil(pressure * 5)) playSfx("tick");
          setPressure(next);
        }}
        onLostPointerCapture={reset}
        onPointerCancel={reset}
        onKeyDown={(e) => { if (e.key === " ") setPressure(1); }}
        onKeyUp={reset}
        onBlur={reset}
      >
        <span ref={origin} className="block">
          <Launcher pressure={pressure} shotId={blast?.id} />
        </span>
        <span className="lily-hint">{disabled ? "Stand by" : pressure ? "Release!" : "Pull ↓ or tap"}</span>
      </button>
      <span role="status" className="sr-only">
        {blast && `${name}, ${blast.n} card${blast.n === 1 ? "" : "s"}`}
      </span>
      {blast && (
        <span key={blast.id} className="lily-blast" aria-hidden>
          {blast.n === 0 ? (
            <span className="lily-puff">Pfft!</span>
          ) : (
            <span className="lily-trajectory">
              {Array.from({ length: blast.n }, (_, i) => (
                <span key={i} className="lily-card" style={{
                  "--arc": `${((i + .5) / blast.n - .5) * 55}px`,
                  animationDelay: `${130 + (i / blast.n) * 100}ms`,
                } as CSSProperties}><PepoBack size="xs" /></span>
              ))}
            </span>
          )}
          <span className="lily-hit" style={{ left: aim.x, top: aim.y }}>
            <span className="truncate">{name}</span>
            <b>{blast.n === 0 ? "Safe!" : `+${blast.n}`}</b>
          </span>
        </span>
      )}
    </div>
  );
}
