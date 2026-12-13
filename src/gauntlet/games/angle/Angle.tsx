import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { ChevronDown, ChevronUp, Minus, Plus } from "lucide-react";
import type { GameProps } from "../../contract";
import { useCompleteOnce, useGameKeys } from "../../kit";
import type { Band, Feedback, Point } from "./logic";
import {
  DIAL_MAX,
  MAX_GUESSES,
  clampGuess,
  dialAngle,
  figureLayout,
  generatePuzzle,
  judge,
  remainingRange,
  typeDigit,
} from "./logic";
import "./angle.css";

const BAND_LABEL: Record<Band, string> = {
  bullseye: "Bullseye",
  scorching: "Scorching",
  hot: "Hot",
  warm: "Warm",
  cool: "Cool",
  cold: "Cold",
};

const rad = (d: number) => (d * Math.PI) / 180;

/* Dial geometry, in viewBox units. */
const DW = 220;
const DH = 124;
const CX = DW / 2;
const CY = 112;
const R = 98;
const onDial = (deg: number, r = R): Point => ({ x: CX + Math.cos(rad(deg)) * r, y: CY - Math.sin(rad(deg)) * r });
const wedge = (from: number, to: number, r = R) => {
  const a = onDial(from, r);
  const b = onDial(to, r);
  return `M${CX} ${CY} L${a.x} ${a.y} A${r} ${r} 0 0 0 ${b.x} ${b.y} Z`;
};

/** A ray drawn as a tapering branch with a leaf near its tip. */
function Branch({ from, to, flip }: { from: Point; to: Point; flip: boolean }) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const w0 = 2.1;
  const w1 = 0.55;
  const body = [
    [from.x + nx * w0, from.y + ny * w0],
    [to.x + nx * w1, to.y + ny * w1],
    [to.x - nx * w1, to.y - ny * w1],
    [from.x - nx * w0, from.y - ny * w0],
  ]
    .map((p) => p.join(","))
    .join(" ");
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const s = flip ? -1 : 1;
  const leafAt = { x: from.x + dx * 0.72 + nx * 3.4 * s, y: from.y + dy * 0.72 + ny * 3.4 * s };
  return (
    <g>
      <polygon points={body} className="gx-angle-bark" />
      <ellipse
        cx={leafAt.x}
        cy={leafAt.y}
        rx={3.6}
        ry={1.5}
        transform={`rotate(${angle + 35 * s} ${leafAt.x} ${leafAt.y})`}
        className="gx-angle-leaf"
      />
      <circle cx={to.x} cy={to.y} r={1.4} className="gx-angle-bud" />
    </g>
  );
}

export default function Angle({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const puzzle = useMemo(() => generatePuzzle(seed), [seed]);
  const layout = useMemo(() => figureLayout(puzzle, 100, 12), [puzzle]);
  const [guess, setGuess] = useState(90);
  const [typed, setTyped] = useState("");
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [over, setOver] = useState<"won" | "lost" | null>(null);
  const complete = useCompleteOnce(onComplete);
  const dialRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const [lo, hi] = useMemo(() => remainingRange(feedback), [feedback]);
  const last = feedback[feedback.length - 1];

  useEffect(() => {
    if (!feedback.length) return;
    onProgress?.(over === "won" ? 1 : Math.max(0, 1 - Math.min(...feedback.map((f) => f.off)) / 90));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedback]);

  const set = (g: number) => {
    if (over) return;
    setNote(null);
    setGuess(clampGuess(g));
  };
  const nudge = (d: number) => {
    setTyped("");
    set(guess + d);
  };

  const submit = () => {
    if (over) return;
    setTyped("");
    if (feedback.some((f) => f.guess === guess)) return setNote(`You already tried ${guess}°`);
    const f = judge(puzzle.target, guess, last?.guess);
    const next = [...feedback, f];
    setFeedback(next);
    setNote(null);
    const reveal = reducedMotion ? 300 : 900;
    if (f.hit) {
      setOver("won");
      complete({ success: true, detail: `It was ${puzzle.target}°`, adjustSeconds: [-15, -10, -5, 0, 5][next.length - 1] }, reveal);
    } else if (next.length >= MAX_GUESSES) {
      setOver("lost");
      complete({ success: false, detail: `The angle was ${puzzle.target}°`, adjustSeconds: 45 }, reveal + 600);
    }
  };

  useGameKeys((e) => {
    if (e.key === "Enter") return submit(), true;
    const step = e.shiftKey ? 5 : 1;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") return nudge(step), true;
    if (e.key === "ArrowDown" || e.key === "ArrowLeft") return nudge(-step), true;
    if (e.key === "PageUp") return nudge(10), true;
    if (e.key === "PageDown") return nudge(-10), true;
    if (e.key === "+" || e.key === "=") return nudge(1), true;
    if (e.key === "-" || e.key === "_") return nudge(-1), true;
    if (/^[0-9]$/.test(e.key)) {
      const t = typeDigit(typed, e.key);
      setTyped(t);
      set(Number(t));
      return true;
    }
    if (e.key === "Backspace") {
      const t = typed.slice(0, -1);
      setTyped(t);
      set(Number(t || 0));
      return true;
    }
  }, !over);

  const fromPointer = (e: ReactPointerEvent<SVGSVGElement>) => {
    const svg = dialRef.current;
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * DW;
    const y = ((e.clientY - box.top) / box.height) * DH;
    setTyped("");
    set(dialAngle(CX, CY, x, y));
  };

  /* The figure: first ray at puzzle.rotation, second one puzzle.target further anticlockwise. */
  const { vertex, tips } = layout;
  const unit = Math.hypot(tips[0].x - vertex.x, tips[0].y - vertex.y) / puzzle.lengths[0];
  const figArc = (deg: number, r: number) => {
    const a = { x: vertex.x + Math.cos(rad(puzzle.rotation)) * r, y: vertex.y - Math.sin(rad(puzzle.rotation)) * r };
    const b = { x: vertex.x + Math.cos(rad(puzzle.rotation + deg)) * r, y: vertex.y - Math.sin(rad(puzzle.rotation + deg)) * r };
    return `M${a.x} ${a.y} A${r} ${r} 0 0 0 ${b.x} ${b.y}`;
  };
  const shown = over && last ? last.guess : null;
  const shownTip =
    shown !== null
      ? { x: vertex.x + Math.cos(rad(puzzle.rotation + shown)) * unit, y: vertex.y - Math.sin(rad(puzzle.rotation + shown)) * unit }
      : null;
  const labelAt = {
    x: vertex.x + Math.cos(rad(puzzle.rotation + puzzle.target / 2)) * 22,
    y: vertex.y - Math.sin(rad(puzzle.rotation + puzzle.target / 2)) * 22,
  };

  const hand = onDial(guess, R - 4);
  const status = over === "won"
    ? `Bullseye! It was ${puzzle.target}°`
    : over === "lost"
      ? `Out of guesses. It was ${puzzle.target}°`
      : note
        ? note
        : last
          ? `${BAND_LABEL[last.band]}${last.trend && last.trend !== "same" ? ` · ${last.trend}` : ""} · go ${last.direction}`
          : "Set the dial to the angle between the branches";
  const left = MAX_GUESSES - feedback.length;

  return (
    <div className="gx-angle flex flex-col items-center gap-1.5 select-none" data-motion={reducedMotion ? "reduce" : "ok"} data-over={over ?? ""}>
      <svg
        className="gx-angle-figure"
        viewBox="0 0 100 100"
        role="img"
        aria-label={over ? `Two branches meeting at ${puzzle.target} degrees` : "Two branches meeting at an angle. How many degrees is it?"}
      >
        {over && <path d={figArc(puzzle.target, 14)} className="gx-angle-arc" />}
        {shownTip && last && !last.hit && (
          <line x1={vertex.x} y1={vertex.y} x2={shownTip.x} y2={shownTip.y} className="gx-angle-ghost" />
        )}
        <Branch from={vertex} to={tips[0]} flip={false} />
        <Branch from={vertex} to={tips[1]} flip />
        <circle cx={vertex.x} cy={vertex.y} r={2.6} className="gx-angle-knot" />
        {over && (
          <text x={labelAt.x} y={labelAt.y} className="gx-angle-label" textAnchor="middle" dominantBaseline="central">
            {puzzle.target}°
          </text>
        )}
      </svg>

      <svg
        ref={dialRef}
        className="gx-angle-dial"
        viewBox={`0 0 ${DW} ${DH}`}
        role="slider"
        tabIndex={0}
        aria-label="Your guess in degrees"
        aria-valuemin={0}
        aria-valuemax={DIAL_MAX}
        aria-valuenow={guess}
        aria-valuetext={`${guess} degrees`}
        onPointerDown={(e) => {
          if (over) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          fromPointer(e);
        }}
        onPointerMove={(e) => dragging.current && fromPointer(e)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        <path d={wedge(0, 180)} className="gx-angle-face" />
        {lo > 0 && <path d={wedge(0, Math.min(DIAL_MAX, lo - 0.5))} className="gx-angle-out" />}
        {hi < DIAL_MAX && <path d={wedge(Math.max(0, hi + 0.5), DIAL_MAX)} className="gx-angle-out" />}
        {Array.from({ length: 37 }, (_, i) => i * 5).map((d) => {
          const major = d % 30 === 0;
          const a = onDial(d, R);
          const b = onDial(d, R - (major ? 9 : d % 10 === 0 ? 6 : 3.5));
          return <line key={d} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={major ? "gx-angle-tick gx-angle-major" : "gx-angle-tick"} />;
        })}
        {[0, 30, 60, 90, 120, 150, 180].map((d) => {
          const p = onDial(d, R - 24);
          return (
            <text key={d} x={p.x} y={Math.min(p.y, CY - 5)} className="gx-angle-num" textAnchor="middle" dominantBaseline="central">
              {d}
            </text>
          );
        })}
        {feedback.map((f, i) => {
          const a = onDial(f.guess, R + 1);
          const b = onDial(f.guess, R - 12);
          return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="gx-angle-past" data-band={f.band} />;
        })}
        <path d={wedge(0, guess, 26)} className="gx-angle-sweep" />
        <line x1={CX} y1={CY} x2={CX + R - 4} y2={CY} className="gx-angle-base" />
        <line x1={CX} y1={CY} x2={hand.x} y2={hand.y} className="gx-angle-hand" />
        <circle cx={hand.x} cy={hand.y} r={7} className="gx-angle-handle" />
        <circle cx={CX} cy={CY} r={3.2} className="gx-angle-pivot" />
      </svg>

      <div className="flex items-center gap-2">
        <button type="button" className="gx-angle-key" onClick={() => nudge(-1)} disabled={!!over} aria-label="One degree less">
          <Minus size={18} />
        </button>
        <output className="gx-angle-value" aria-live="off">
          {guess}
          <span className="text-gx-muted">°</span>
        </output>
        <button type="button" className="gx-angle-key" onClick={() => nudge(1)} disabled={!!over} aria-label="One degree more">
          <Plus size={18} />
        </button>
        <button type="button" className="gx-btn gx-btn-primary gx-angle-go" onClick={submit} disabled={!!over}>
          Guess
        </button>
      </div>

      <p className="gx-angle-status" role="status" aria-live="polite" data-band={over ? (over === "won" ? "bullseye" : "lost") : !note && last ? last.band : ""}>
        {status}
      </p>

      <ol className="gx-angle-history" aria-label={`Guesses, ${left} left`}>
        {Array.from({ length: MAX_GUESSES }, (_, i) => {
          const f = feedback[i];
          if (!f) return <li key={i} className="gx-angle-chip" data-empty="true" aria-label="Unused guess" />;
          const Icon = f.direction === "wider" ? ChevronUp : ChevronDown;
          return (
            <li
              key={i}
              className="gx-angle-chip"
              data-band={f.band}
              aria-label={`${f.guess} degrees, ${BAND_LABEL[f.band]}${f.direction ? `, go ${f.direction}` : ""}`}
            >
              {f.guess}°{f.direction && <Icon size={14} aria-hidden />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
