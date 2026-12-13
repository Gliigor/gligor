import { PointerEvent, useMemo, useRef, useState } from "react";
import type { GameProps } from "../../contract";
import { useCompleteOnce, useGameKeys } from "../../kit";
import { CutResult, NEUTRAL, Pt, checkCut, clip, makePuzzle, measure, scoreOf } from "./logic";
import "./ratio.css";

const path = (poly: Pt[]) => (poly.length ? `M${poly.map((p) => `${p.x * 100},${p.y * 100}`).join("L")}Z` : "");

const CHECK_TEXT = {
  "start-inside": "Start your cut off the lily pad",
  "end-inside": "Carry the cut right across and off the pad",
  miss: "That missed the pad — cut across it",
  short: "Drag a longer line across the pad",
} as const;

export default function LilySlice({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const puzzle = useMemo(() => makePuzzle(seed), [seed]);
  const svg = useRef<SVGSVGElement>(null);
  const [from, setFrom] = useState<Pt | null>(null);
  const [to, setTo] = useState<Pt | null>(null);
  const [cut, setCut] = useState<{ a: Pt; b: Pt; m: CutResult } | null>(null);
  const [note, setNote] = useState("");
  // keyboard: a line you can turn (←/→) and slide (↑/↓), Enter to cut
  const [kb, setKb] = useState<{ angle: number; offset: number } | null>(null);
  const complete = useCompleteOnce(onComplete);
  const [a, b] = puzzle.ratio;

  const toPt = (e: PointerEvent): Pt => {
    const el = svg.current!;
    const box = el.getBoundingClientRect();
    return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
  };

  const commit = (p: Pt, q: Pt) => {
    if (cut) return;
    const ok = checkCut(puzzle, p, q);
    if (ok !== "ok") {
      setNote(CHECK_TEXT[ok]);
      setFrom(null);
      setTo(null);
      return;
    }
    const m = measure(puzzle, p, q);
    setCut({ a: p, b: q, m });
    setNote("");
    onProgress?.(1);
    const pct = Math.round(m.small * 100);
    const want = Math.round((a / (a + b)) * 100);
    complete(
      { success: true, detail: `Cut ${pct}% · aimed for ${want}%`, adjustSeconds: scoreOf(m.off) },
      reducedMotion ? 700 : 1600,
    );
  };

  const onDown = (e: PointerEvent) => {
    if (cut) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const p = toPt(e);
    setFrom(p);
    setTo(p);
    setKb(null);
    setNote("");
  };
  const onMove = (e: PointerEvent) => from && !cut && setTo(toPt(e));
  const onUp = (e: PointerEvent) => {
    if (!from || cut) return;
    commit(from, toPt(e));
  };

  const kbLine = (k: { angle: number; offset: number }): [Pt, Pt] => {
    const t = (k.angle * Math.PI) / 180;
    const nx = -Math.sin(t);
    const ny = Math.cos(t);
    const cx = 0.5 + nx * k.offset;
    const cy = 0.5 + ny * k.offset;
    return [
      { x: cx - Math.cos(t) * 0.75, y: cy - Math.sin(t) * 0.75 },
      { x: cx + Math.cos(t) * 0.75, y: cy + Math.sin(t) * 0.75 },
    ];
  };
  useGameKeys((e) => {
    const k = kb ?? { angle: 90, offset: 0 };
    const set = (n: { angle: number; offset: number }) => (setKb(n), setFrom(null), setTo(null));
    if (e.key === "ArrowLeft") return set({ ...k, angle: k.angle - 3 }), true;
    if (e.key === "ArrowRight") return set({ ...k, angle: k.angle + 3 }), true;
    if (e.key === "ArrowUp") return set({ ...k, offset: Math.max(-0.45, k.offset - 0.01) }), true;
    if (e.key === "ArrowDown") return set({ ...k, offset: Math.min(0.45, k.offset + 0.01) }), true;
    if (e.key === "Enter" && kb) {
      const [p, q] = kbLine(kb);
      return commit(p, q), true;
    }
  }, !cut);

  const line: [Pt, Pt] | null = cut ? [cut.a, cut.b] : from && to ? [from, to] : kb ? kbLine(kb) : null;
  const pieces = cut
    ? [clip(puzzle.pad, cut.a, cut.b, true), clip(puzzle.pad, cut.a, cut.b, false)]
    : null;
  const centroid = (poly: Pt[]) => ({
    x: poly.reduce((s, p) => s + p.x, 0) / poly.length,
    y: poly.reduce((s, p) => s + p.y, 0) / poly.length,
  });
  const good = cut ? cut.m.off <= NEUTRAL : false;
  const adj = cut ? scoreOf(cut.m.off) : 0;

  return (
    <div className="gx-ratio flex flex-col items-center gap-2">
      <p className="text-center">
        <span className="text-sm text-gx-muted">Cut it </span>
        <span className="font-gx-mono text-2xl font-bold text-gx-accent">
          {a} : {b}
        </span>
        <span className="ml-2 text-xs text-gx-muted">(smaller piece {Math.round((a / (a + b)) * 100)}%)</span>
      </p>
      <svg
        ref={svg}
        viewBox="0 0 100 100"
        className="gx-ratio-board"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        role="img"
        aria-label={`A lily pad with a hole. Drag one straight line across it to split it ${a} to ${b}. Keyboard: arrows aim, Enter cuts.`}
      >
        <defs>
          <radialGradient id="gx-ratio-pad" cx="0.45" cy="0.4" r="0.7">
            <stop offset="0" stopColor="#7fcf72" />
            <stop offset="1" stopColor="#3f8f4a" />
          </radialGradient>
        </defs>
        <rect width="100" height="100" fill="url(#gx-ratio-water)" className="gx-ratio-water" />
        {pieces ? (
          <>
            <path d={path(pieces[0])} fill="#7fcf72" stroke="#1f4d2a" strokeWidth="0.6" />
            <path d={path(pieces[1])} fill="#f5d37a" stroke="#6b4c0a" strokeWidth="0.6" />
          </>
        ) : (
          <path d={path(puzzle.pad)} fill="url(#gx-ratio-pad)" stroke="#1f4d2a" strokeWidth="0.6" />
        )}
        <path d={path(puzzle.hole)} className="gx-ratio-hole" stroke="#1f4d2a" strokeWidth="0.5" />
        {!pieces &&
          [0.3, 0.55].map((s, k) => (
            <path
              key={k}
              d={`M50,50 L${50 + 30 * Math.cos(k * 2.1 + 0.5)},${50 + 30 * Math.sin(k * 2.1 + 0.5)}`}
              stroke="#2f6e38"
              strokeWidth={0.5 + s}
              opacity="0.5"
              pointerEvents="none"
            />
          ))}
        {line && (
          <line
            x1={line[0].x * 100}
            y1={line[0].y * 100}
            x2={line[1].x * 100}
            y2={line[1].y * 100}
            stroke={cut ? "#fff" : "#fff6d0"}
            strokeWidth="0.8"
            strokeDasharray={cut ? undefined : "2 1.5"}
            strokeLinecap="round"
          />
        )}
        {pieces &&
          cut &&
          pieces.map((poly, k) =>
            poly.length ? (
              <text
                key={k}
                x={centroid(poly).x * 100}
                y={centroid(poly).y * 100}
                textAnchor="middle"
                className="gx-ratio-pct"
              >
                {Math.round((k === 0 ? cut.m.left : cut.m.right) * 100)}%
              </text>
            ) : null,
          )}
      </svg>
      <p className="h-5 text-sm font-semibold" role="status" aria-live="polite">
        {cut ? (
          <span className={good ? "text-gx-good" : "text-gx-bad"}>
            {cut.m.off < 1 ? "Perfect slice!" : `${cut.m.off.toFixed(1)} points off`} · {adj < 0 ? `−${-adj}s` : adj > 0 ? `+${adj}s` : "±0s"}
          </span>
        ) : (
          <span className="text-gx-accent">{note || "Drag one straight cut from water to water"}</span>
        )}
      </p>
    </div>
  );
}
