/**
 * The daily track. The same date always gives exactly the same track, on every
 * device and on the server.
 *
 * The track is a ribbon sampled every DS metres. Its heading always stays
 * within ±MAX_HEADING of the start direction, so the road keeps moving forward
 * and can never cross itself.
 */
import { clamp, dcos, dsin, hashSeed, rng } from "./dmath";

export const DS = 2;

/**
 * Rules (physics) version per day. Runs are replayed with the rules of their
 * day, so a change only starts with the next day's track and never upsets a
 * leaderboard that's already running. Each version gets its own leaderboard.
 *
 *  4 — until 17 Dec 2026
 *  5 — from 18 Dec 2026: brakes bite harder in a straight line than mid-turn,
 *      and barriers are stickier (slower to pull away after a hit).
 */
export const LATEST_RULES = 5;
const RULES_FROM: [string, number][] = [["2026-12-18", 5]];
export function rulesFor(day: string): number {
  let v = 4;
  for (const [from, ver] of RULES_FROM) if (day >= from) v = ver;
  return v;
}
export const WIDTH = 13;
const MAX_HEADING = 1.45;
const TARGET_LENGTH = 1480;

export interface Turn {
  /** Where the turn starts and ends, in metres along the track. */
  s0: number;
  s1: number;
  /** +1 turns right, -1 turns left. */
  dir: number;
  radius: number;
  /** One of the day's few tricky spots: a hairpin or a quick S-bend. */
  hard: boolean;
}

export interface Track {
  day: string;
  /** Rules version for this day (see rulesFor). */
  rules: number;
  n: number;
  x: Float64Array;
  z: Float64Array;
  y: Float64Array;
  h: Float64Array;
  bank: Float64Array;
  w: Float64Array;
  /** Total length in metres. */
  length: number;
  /** Checkpoint positions (metres along the track); the last one is the finish line. */
  checkpoints: number[];
  finish: number;
  turns: Turn[];
  /** Where each jump's lip is. */
  jumps: number[];
  /** Seed for scenery (trees, rocks) so it also changes every day. */
  sceneSeed: number;
}

type Piece = { kind: "straight"; len: number; jump: boolean } | { kind: "turn"; radius: number; angle: number; hard?: boolean };

export function makeTrack(day: string): Track {
  const seed = hashSeed("pepe-rally/" + day);
  const r = rng(seed);
  const pick = (a: number, b: number) => a + (b - a) * r();

  // 1. Lay out straights and turns.
  const pieces: Piece[] = [{ kind: "straight", len: 70, jump: false }];
  let heading = 0;
  let len = 70;
  let jumps = 0;
  let lastWasTurn = false;
  const roomFor = (dir: number) => (dir > 0 ? MAX_HEADING - heading : MAX_HEADING + heading);
  const addTurn = (radius: number, angle: number, hard = false) => {
    pieces.push({ kind: "turn", radius, angle, hard });
    heading += angle;
    len += radius * Math.abs(angle);
    lastWasTurn = true;
  };
  const addStraight = (sl: number, jump = false) => {
    pieces.push({ kind: "straight", len: sl, jump });
    len += sl;
    lastWasTurn = false;
  };

  // A few tricky spots, spread out along the track (never bunched together).
  const hardCount = 2 + (r() < 0.4 ? 1 : 0);
  const hardAt: number[] = [];
  for (let k = 0; k < hardCount; k++) {
    const span = (TARGET_LENGTH - 520) / hardCount;
    hardAt.push(Math.round(240 + span * k + pick(0.1, 0.6) * span));
  }

  while (len < TARGET_LENGTH - 110) {
    if (hardAt.length && len >= hardAt[0]) {
      hardAt.shift();
      // A straight first, so there's room to brake.
      addStraight(Math.round(pick(55, 90)));
      const dir = heading <= 0 ? 1 : -1;
      const hairpinAngle = Math.min(pick(1.6, 2.5), roomFor(dir) - 0.02);
      if (r() < 0.55 && hairpinAngle >= 1.3) {
        // Hairpin: tight and long, swinging right round.
        addTurn(Math.round(pick(19, 26)), hairpinAngle * dir, true);
      } else {
        // S-bend: two quick flicks one way then the other.
        const a = Math.min(pick(0.65, 1.0), roomFor(dir) - 0.02);
        addTurn(Math.round(pick(20, 28)), a * dir, true);
        addStraight(Math.round(pick(4, 10)));
        addTurn(Math.round(pick(20, 28)), -a * dir, true);
      }
      addStraight(Math.round(pick(35, 60)));
      continue;
    }
    const roll = r();
    // Mostly bends: only now and then a straight long enough to reach full speed.
    if (lastWasTurn && roll < 0.24) {
      const sl = Math.round(roll < 0.06 ? pick(110, 150) : pick(25, 70));
      const jump = sl >= 110 && jumps < 2 && len > 250 && r() < 0.6;
      if (jump) jumps++;
      addStraight(sl, jump);
      continue;
    }
    // Tight bends, medium bends and fast sweepers.
    const style = r();
    const radius = style < 0.35 ? pick(28, 45) : style < 0.8 ? pick(48, 85) : pick(95, 160);
    let angle = style < 0.35 ? pick(0.8, 1.5) : pick(0.45, 1.15);
    // Turn back towards the middle when the road has wandered far to one side.
    let dir = r() < 0.5 ? -1 : 1;
    if (heading > 0.5 && r() < 0.75) dir = -1;
    if (heading < -0.5 && r() < 0.75) dir = 1;
    if (roomFor(dir) < 0.3) dir = -dir;
    angle = Math.min(angle, roomFor(dir));
    if (angle < 0.25) continue;
    addTurn(radius, angle * dir);
  }
  pieces.push({ kind: "straight", len: 110, jump: false });

  // 2. Walk the pieces and sample the centre line.
  const xs: number[] = [0];
  const zs: number[] = [0];
  const hs: number[] = [0];
  const ks: number[] = [0];
  const turns: Turn[] = [];
  const jumpAt: number[] = [];
  let x = 0;
  let z = 0;
  let h = 0;
  const step = (dh: number) => {
    const mid = h + dh / 2;
    x += dcos(mid) * DS;
    z += dsin(mid) * DS;
    h += dh;
    xs.push(x);
    zs.push(z);
    hs.push(h);
    ks.push(dh / DS);
  };
  for (const p of pieces) {
    if (p.kind === "straight") {
      const n = Math.round(p.len / DS);
      if (p.jump) jumpAt.push((xs.length - 1) * DS + Math.min(40, p.len * 0.3) + 18);
      for (let i = 0; i < n; i++) step(0);
    } else {
      const arc = p.radius * Math.abs(p.angle);
      const n = Math.max(2, Math.round(arc / DS));
      const s0 = (xs.length - 1) * DS;
      for (let i = 0; i < n; i++) step(p.angle / n);
      turns.push({ s0, s1: (xs.length - 1) * DS, dir: p.angle > 0 ? 1 : -1, radius: p.radius, hard: !!p.hard });
    }
  }
  const n = xs.length;
  const length = (n - 1) * DS;

  // 3. Rolling hills, plus a ramp before each jump.
  const hills: [number, number, number][] = [];
  for (let i = 0; i < 3; i++) hills.push([pick(3, 7) / (i + 1), pick(260, 520) / (i + 1), pick(0, 6.283)]);
  const ys = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const s = i * DS;
    let y = 0;
    for (const [a, l, ph] of hills) y += a * dsin(s / l + ph);
    ys[i] = y;
  }
  const y0 = ys[0];
  for (let i = 0; i < n; i++) ys[i] -= y0;
  // Keep the start and finish areas flat.
  for (let i = 0; i < n; i++) {
    const s = i * DS;
    const fade = clamp(Math.min(s - 30, length - 60 - s) / 120, 0, 1);
    ys[i] *= fade * fade * (3 - 2 * fade);
  }
  const RAMP = 16;
  for (const lip of jumpAt) {
    for (let i = 0; i < n; i++) {
      const u = i * DS - (lip - RAMP);
      if (u >= 0 && u <= RAMP) {
        const t = u / RAMP;
        ys[i] += 2.4 * t * Math.sqrt(t);
      }
    }
  }

  // 4. Bank the corners (inside lower), smoothed so it rolls in and out.
  const raw = new Float64Array(n);
  for (let i = 0; i < n; i++) raw[i] = clamp(ks[i] * 7, -0.16, 0.16);
  const bank = new Float64Array(n);
  const W = 12;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let c = 0;
    for (let j = i - W; j <= i + W; j++) {
      if (j < 0 || j >= n) continue;
      sum += raw[j];
      c++;
    }
    bank[i] = sum / c;
  }

  const w = new Float64Array(n).fill(WIDTH);
  const finish = length - 70;
  const checkpoints: number[] = [];
  const CP = 5;
  for (let k = 1; k < CP; k++) checkpoints.push(Math.round((finish * k) / CP));
  checkpoints.push(finish);

  return {
    day,
    rules: rulesFor(day),
    n,
    x: Float64Array.from(xs),
    z: Float64Array.from(zs),
    y: ys,
    h: Float64Array.from(hs),
    bank,
    w,
    length,
    checkpoints,
    finish,
    turns,
    jumps: jumpAt,
    sceneSeed: hashSeed("pepe-rally-scene/" + day),
  };
}

/** Today's date in the Netherlands, e.g. "2026-12-16". A new track starts at midnight there. */
export function todayKey(now = new Date()): string {
  return dayKey(now);
}

export function dayKey(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
