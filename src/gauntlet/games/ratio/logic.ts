import { createRng } from "../../kit";

/**
 * Lily Slice: one straight cut across a lily pad (it has a notch, and a hole
 * where a dewdrop sits). Aim for the asked split, like 1 : 3. Coordinates run
 * 0..1 across the board.
 */
export type Pt = { x: number; y: number };

export interface Puzzle {
  pad: Pt[];
  hole: Pt[];
  /** The asked split as a : b with a ≤ b; the smaller piece should be a/(a+b). */
  ratio: [number, number];
}

const RATIOS: [number, number][] = [
  [1, 1],
  [1, 2],
  [1, 3],
  [2, 3],
  [1, 4],
  [3, 5],
  [2, 5],
  [3, 7],
];

export function makePuzzle(seed: string): Puzzle {
  const rng = createRng(`ratio:${seed}`);
  const cx = 0.5;
  const cy = 0.5;
  const R = 0.38;
  const waves = [2, 3, 5].map((k) => ({ k, amp: 0.025 + rng.next() * 0.035, ph: rng.next() * Math.PI * 2 }));
  const notchAt = rng.next() * Math.PI * 2;
  const notchHalf = 0.16 + rng.next() * 0.08;
  const N = 120;
  const pad: Pt[] = [];
  for (let s = 0; s < N; s++) {
    const t = (s / N) * Math.PI * 2;
    let r = R * (1 + waves.reduce((a, w) => a + w.amp * Math.sin(w.k * t + w.ph), 0));
    const d = Math.abs(Math.atan2(Math.sin(t - notchAt), Math.cos(t - notchAt)));
    if (d < notchHalf) r *= 0.18 + 0.82 * (d / notchHalf); // the lily pad's V notch
    pad.push({ x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) });
  }
  // The dewdrop hole sits away from the notch, fully on the pad.
  let hole: Pt[] = [];
  for (let tries = 0; tries < 30; tries++) {
    const ha = notchAt + Math.PI + (rng.next() - 0.5) * 2.2;
    const hd = 0.08 + rng.next() * 0.1;
    const hr = 0.055 + rng.next() * 0.03;
    hole = [];
    for (let s = 0; s < 40; s++) {
      const t = (s / 40) * Math.PI * 2;
      const r = hr * (1 + 0.12 * Math.sin(3 * t + ha));
      hole.push({ x: cx + hd * Math.cos(ha) + r * Math.cos(t), y: cy + hd * Math.sin(ha) + r * Math.sin(t) });
    }
    if (hole.every((h) => pointInPoly(h, pad))) break;
  }
  return { pad, hole, ratio: rng.pick(RATIOS) };
}

export function area(poly: Pt[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

/** Which side of the line a→b a point is on (positive = left). */
const side = (a: Pt, b: Pt, p: Pt) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

/** Keep the part of a polygon on one side of the line a→b (Sutherland–Hodgman; area-correct for concave shapes). */
export function clip(poly: Pt[], a: Pt, b: Pt, keepLeft: boolean): Pt[] {
  const inside = (p: Pt) => (keepLeft ? side(a, b, p) >= 0 : side(a, b, p) <= 0);
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const pin = inside(p);
    const qin = inside(q);
    if (pin) out.push(p);
    if (pin !== qin) {
      const sp = side(a, b, p);
      const sq = side(a, b, q);
      const t = sp / (sp - sq);
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  }
  return out;
}

export function pointInPoly(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const d1 = side(a, b, c);
  const d2 = side(a, b, d);
  const d3 = side(c, d, a);
  const d4 = side(c, d, b);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

export type CutCheck = "ok" | "start-inside" | "end-inside" | "miss" | "short";

/** A cut has to start and end off the pad and actually go through it. */
export function checkCut(puzzle: Puzzle, a: Pt, b: Pt): CutCheck {
  if (Math.hypot(b.x - a.x, b.y - a.y) < 0.05) return "short";
  if (pointInPoly(a, puzzle.pad)) return "start-inside";
  if (pointInPoly(b, puzzle.pad)) return "end-inside";
  const hits = puzzle.pad.some((p, i) => segmentsCross(a, b, p, puzzle.pad[(i + 1) % puzzle.pad.length]));
  return hits ? "ok" : "miss";
}

export interface CutResult {
  /** Share of the pad (without the hole) on each side of the cut. */
  left: number;
  right: number;
  /** The smaller piece, 0..0.5. */
  small: number;
  /** How far the smaller piece is from the asked share, in percentage points. */
  off: number;
}

export function measure(puzzle: Puzzle, a: Pt, b: Pt): CutResult {
  const total = area(puzzle.pad) - area(puzzle.hole);
  const left = (area(clip(puzzle.pad, a, b, true)) - area(clip(puzzle.hole, a, b, true))) / total;
  const right = 1 - left;
  const small = Math.min(left, right);
  const want = puzzle.ratio[0] / (puzzle.ratio[0] + puzzle.ratio[1]);
  return { left, right, small, off: Math.abs(small - want) * 100 };
}

export const NEUTRAL = 7;
export const SLOPE = 3;
export const CAP = 45;

/** Within 7 points: 3 s off per point under; beyond: 3 s added per point over, at most 45 s. */
export function scoreOf(off: number): number {
  const s = off <= NEUTRAL ? -SLOPE * (NEUTRAL - off) : Math.min(CAP, SLOPE * (off - NEUTRAL));
  return Math.round(s) || 0;
}
