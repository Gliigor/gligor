import { createRng } from "../../kit";

/** Smallest and largest angle a puzzle can have, in whole degrees. */
export const MIN_ANGLE = 10;
export const MAX_ANGLE = 170;
/** The dial covers a half turn. */
export const DIAL_MAX = 180;
/** A guess within this many degrees of the answer wins. */
export const TOLERANCE = 3;
export const MAX_GUESSES = 5;

export interface Puzzle {
  /** The angle between the two rays, in whole degrees. */
  target: number;
  /** Direction of the first ray, degrees counter-clockwise from "pointing right". */
  rotation: number;
  /** Length of each ray relative to the longer one (0..1], so tip spacing is no shortcut. */
  lengths: [number, number];
}

export function generatePuzzle(seed: string): Puzzle {
  const rng = createRng(`angle:${seed}`);
  const target = rng.range(MIN_ANGLE, MAX_ANGLE);
  const rotation = rng.int(360);
  const short = 0.72 + rng.int(19) / 100;
  const lengths: [number, number] = rng.chance(0.5) ? [1, short] : [short, 1];
  return { target, rotation, lengths };
}

export const clampGuess = (g: number) => Math.min(DIAL_MAX, Math.max(0, Math.round(g)));

export type Band = "bullseye" | "scorching" | "hot" | "warm" | "cool" | "cold";
export type Direction = "wider" | "narrower";
export type Trend = "hotter" | "colder" | "same";

export interface Feedback {
  guess: number;
  /** Absolute error in degrees. */
  off: number;
  hit: boolean;
  band: Band;
  /** Which way the answer lies (null on a hit). */
  direction: Direction | null;
  /** Compared with the previous guess (null for the first guess). */
  trend: Trend | null;
}

export function bandOf(off: number): Band {
  if (off <= TOLERANCE) return "bullseye";
  if (off <= 8) return "scorching";
  if (off <= 15) return "hot";
  if (off <= 30) return "warm";
  if (off <= 55) return "cool";
  return "cold";
}

export function judge(target: number, guess: number, previous?: number): Feedback {
  const off = Math.abs(target - guess);
  const hit = off <= TOLERANCE;
  let trend: Trend | null = null;
  if (previous !== undefined) {
    const before = Math.abs(target - previous);
    trend = off < before ? "hotter" : off > before ? "colder" : "same";
  }
  return {
    guess,
    off,
    hit,
    band: bandOf(off),
    direction: hit ? null : target > guess ? "wider" : "narrower",
    trend,
  };
}

/** Every guess judged in order. */
export function judgeAll(target: number, guesses: readonly number[]): Feedback[] {
  return guesses.map((g, i) => judge(target, g, i ? guesses[i - 1] : undefined));
}

/**
 * The answers still consistent with the wider/narrower hints given so far
 * (the temperature words narrow it further, but this alone is enough to win).
 */
export function remainingRange(feedback: readonly Feedback[]): [number, number] {
  let lo = MIN_ANGLE;
  let hi = MAX_ANGLE;
  for (const f of feedback) {
    if (f.direction === "wider") lo = Math.max(lo, f.guess + TOLERANCE + 1);
    if (f.direction === "narrower") hi = Math.min(hi, f.guess - TOLERANCE - 1);
  }
  return [lo, hi];
}

/** The guess that splits the remaining range in half: always wins within MAX_GUESSES. */
export function bisectGuess(feedback: readonly Feedback[]): number {
  const [lo, hi] = remainingRange(feedback);
  return Math.round((lo + hi) / 2);
}

export interface Point {
  x: number;
  y: number;
}

/**
 * Where to draw the figure in a size x size box: the vertex and both ray tips,
 * scaled and centred so the whole shape fills the box (screen y points down).
 */
export function figureLayout(p: Puzzle, size = 100, pad = 12): { vertex: Point; tips: [Point, Point] } {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dirs = [p.rotation, p.rotation + p.target];
  const raw = dirs.map((d, i) => ({ x: Math.cos(rad(d)) * p.lengths[i], y: -Math.sin(rad(d)) * p.lengths[i] }));
  const xs = [0, raw[0].x, raw[1].x];
  const ys = [0, raw[0].y, raw[1].y];
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const scale = (size - 2 * pad) / Math.max(maxX - minX, maxY - minY);
  const ox = (size - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = (size - (maxY - minY) * scale) / 2 - minY * scale;
  const at = (q: Point): Point => ({ x: ox + q.x * scale, y: oy + q.y * scale });
  return { vertex: at({ x: 0, y: 0 }), tips: [at(raw[0]), at(raw[1])] };
}

/** Angle in degrees (0..180, counter-clockwise from the right) of a point seen from a dial centre. */
export function dialAngle(cx: number, cy: number, x: number, y: number): number {
  const a = (Math.atan2(cy - y, x - cx) * 180) / Math.PI;
  if (a < -90) return DIAL_MAX;
  if (a < 0) return 0;
  return clampGuess(a);
}

/**
 * Typing digits builds a number: "4" then "7" is 47. A digit that would go past
 * the dial (or a fourth digit) starts a new number.
 */
export function typeDigit(buffer: string, digit: string): string {
  const next = buffer === "0" ? digit : buffer + digit;
  if (next.length > 3 || Number(next) > DIAL_MAX) return digit;
  return next;
}
