import { createRng, Rng } from "@/gauntlet/rng";

/** SVG path data for a conifer whose trunk stands at (x, base). */
function pine(x: number, base: number, h: number, rng: Rng): string {
  const w = h * (0.2 + rng.next() * 0.08);
  const tiers = 5 + rng.int(3);
  const trunkH = h * 0.035;
  const trunkW = Math.max(2, w * 0.12);
  let d = `M${x - trunkW / 2},${base}h${trunkW}v${-trunkH - 2}h${-trunkW}z`;
  const crownBase = base - trunkH;
  const crownH = h - trunkH;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const y = crownBase - crownH * t * 0.82;
    const tw = w * (1 - t * 0.78) * (0.9 + rng.next() * 0.2);
    const th = crownH * (0.34 - t * 0.12);
    const tip = y - th;
    const sag = th * 0.16;
    d += `M${x - tw},${y}Q${x - tw * 0.35},${y - th * 0.3} ${x},${tip}Q${x + tw * 0.35},${y - th * 0.3} ${x + tw},${y}Q${x},${y - sag} ${x - tw},${y}z`;
  }
  return d;
}

const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r},${cy}a${r},${r} 0 1,0 ${r * 2},0a${r},${r} 0 1,0 ${-r * 2},0z`;

/** A rounded broadleaf tree. */
function broadleaf(x: number, base: number, h: number, rng: Rng): string {
  const trunkW = Math.max(3, h * 0.05);
  const crownR = h * (0.2 + rng.next() * 0.05);
  const cy = base - h + crownR;
  let d = `M${x - trunkW / 2},${base}L${x - trunkW * 0.3},${cy}h${trunkW * 0.6}L${x + trunkW / 2},${base}z`;
  const blobs = 4 + rng.int(3);
  for (let i = 0; i < blobs; i++) {
    const a = (i / blobs) * Math.PI * 2 + rng.next();
    const r = crownR * (0.55 + rng.next() * 0.25);
    d += circle(x + Math.cos(a) * crownR * 0.5, cy + Math.sin(a) * crownR * 0.42, r);
  }
  return d + circle(x, cy, crownR * 0.7);
}

/** One tree at an exact spot. */
export function treeAt(x: number, base: number, h: number, seed: string, kind: "pine" | "broadleaf" = "pine"): string {
  const rng = createRng(seed);
  return kind === "pine" ? pine(x, base, h, rng) : broadleaf(x, base, h, rng);
}

export interface ForestOptions {
  width: number;
  /** y of the ground line. */
  base: number;
  minH: number;
  maxH: number;
  /** Average gap between trunks, in px. */
  spacing: number;
  /** Share of broadleaf trees (0..1). */
  broadleaf?: number;
  seed: string;
  /** Leave clearings (no trees) around these x positions, with this half-width. */
  clearings?: { x: number; half: number }[];
}

export function forestPath(o: ForestOptions): string {
  const rng = createRng(o.seed);
  let d = "";
  let x = -o.spacing * rng.next();
  while (x < o.width + o.spacing) {
    const inClearing = o.clearings?.some((c) => Math.abs(x - c.x) < c.half);
    const h = o.minH + (o.maxH - o.minH) * Math.pow(rng.next(), 0.8) * (inClearing ? 0.45 : 1);
    const jitter = (rng.next() - 0.5) * o.spacing * 0.5;
    const y = o.base + rng.next() * 6;
    if (!inClearing || rng.chance(0.35)) {
      d += rng.chance(o.broadleaf ?? 0) ? broadleaf(x + jitter, y, h, rng) : pine(x + jitter, y, h, rng);
    }
    x += o.spacing * (0.55 + rng.next() * 0.9);
  }
  return d;
}

/** A wavy band from the line y=base (± amp) down to y=bottom. */
export function groundPath(width: number, base: number, amp: number, bottom: number, seed: string, step = 120): string {
  const rng = createRng(seed);
  let d = `M0,${bottom}L0,${base}`;
  let prevX = 0;
  let prevY = base;
  for (let x = step; x <= width + step; x += step) {
    const y = base + (rng.next() - 0.5) * 2 * amp;
    const cx = (prevX + x) / 2;
    d += `Q${prevX + step * 0.25},${prevY} ${cx},${(prevY + y) / 2}`;
    prevX = x;
    prevY = y;
  }
  return d + `L${prevX},${bottom}z`;
}
