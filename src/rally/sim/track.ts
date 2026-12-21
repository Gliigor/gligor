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
const RULES_FROM: [string, number][] = [
  ["2026-12-18", 5],
  ["2026-12-19", 6],
  ["2026-12-21", 7],
  ["2026-12-23", 8],
];
export function rulesFor(day: string): number {
  let v = 4;
  for (const [from, ver] of RULES_FROM) if (day >= from) v = ver;
  return v;
}
/**
 * Track layout version per day. Like the rules, a new layout style only starts
 * with a new day, so a track never changes once it's out.
 *
 *  1 — until 18 Dec 2026
 *  2 — from 19 Dec 2026: a different opening every day (sweeper, first-corner
 *      brake test, chicane, drag strip or esses), a "character" per day (flowing
 *      or technical), more varied hills, a third tricky-spot type (a bend that
 *      tightens) and a scenery theme per day.
 *  3 — from 23 Dec 2026: four or five braking corners, a road that gets wider
 *      and narrower, and wide corners with two extra lines to pick from: a
 *      groomed "carve lane" round the outside and deep snow on the inside.
 */
const LAYOUT_FROM: [string, number][] = [
  ["2026-12-19", 2],
  ["2026-12-23", 3],
];
export function layoutFor(day: string): number {
  let v = 1;
  for (const [from, ver] of LAYOUT_FROM) if (day >= from) v = ver;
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
  /** What the warning sign says (layout 2 and later). */
  kind?: HardKind;
}

/**
 * A lane with its own surface (layout 3).
 *  carve  — groomed snow round the outside of a wide corner: steering costs no
 *           speed there and the car turns in harder, but it's the long way round.
 *  powder — deep snow on the inside: the short way, but it drags.
 */
export interface Lane {
  kind: "carve" | "powder";
  s0: number;
  s1: number;
  /** Which side of the road, +1 = right. */
  side: number;
  /** Width in metres, measured from the road edge. */
  width: number;
}

export interface Track {
  day: string;
  /** Rules version for this day (see rulesFor). */
  rules: number;
  /** Layout version for this day (see layoutFor). */
  layout: number;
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
  /** Lanes with their own surface (empty before layout 3). */
  lanes: Lane[];
  /** Seed for scenery (trees, rocks) so it also changes every day. */
  sceneSeed: number;
}

export type HardKind = "hairpin" | "sbend" | "tightens" | "square";
/** `w` is the road width on this piece; `lanes` gives a corner its carve lane and deep-snow inside. */
type Piece =
  | { kind: "straight"; len: number; jump: boolean; w?: number }
  | { kind: "turn"; radius: number; angle: number; hard?: boolean; label?: HardKind; w?: number; lanes?: boolean };

export function makeTrack(day: string): Track {
  const layout = layoutFor(day);
  if (layout >= 3) return makeTrack3(day, layout);
  if (layout >= 2) return makeTrack2(day, layout);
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
  return finishTrack(day, 1, pieces, r, 1);
}

/** Layout 2: more variety from the very first metre. */
function makeTrack2(day: string, layout: number): Track {
  const r = rng(hashSeed(`pepe-rally/layout${layout}/` + day));
  const pick = (a: number, b: number) => a + (b - a) * r();
  const side = () => (r() < 0.5 ? -1 : 1);

  const pieces: Piece[] = [];
  let heading = 0;
  let len = 0;
  let jumps = 0;
  let lastWasTurn = false;
  const roomFor = (dir: number) => (dir > 0 ? MAX_HEADING - heading : MAX_HEADING + heading);
  const addTurn = (radius: number, angle: number, hard = false, label?: HardKind) => {
    pieces.push({ kind: "turn", radius: Math.round(radius), angle, hard, label });
    heading += angle;
    len += radius * Math.abs(angle);
    lastWasTurn = true;
  };
  const addStraight = (sl: number, jump = false) => {
    pieces.push({ kind: "straight", len: Math.round(sl), jump });
    len += Math.round(sl);
    lastWasTurn = false;
  };

  // The day's character: flowing days have more fast sweepers, technical days more tight bends.
  const flow = r();
  const tightP = 0.5 - 0.3 * flow;
  const sweepP = 0.1 + 0.3 * flow;
  const straightP = pick(0.16, 0.3);

  // The start: the gantry needs a straight, then one of five openings.
  addStraight(pick(45, 80));
  const open = Math.floor(r() * 5);
  const d0 = side();
  if (open === 0) {
    // Fast sweeper: keep your foot in.
    addTurn(pick(110, 160), pick(0.6, 1.0) * d0);
  } else if (open === 1) {
    // Brake test: a tight first corner straight away.
    addTurn(pick(28, 36), pick(1.1, 1.4) * d0);
  } else if (open === 2) {
    // Chicane.
    const a = pick(0.55, 0.8);
    addTurn(pick(38, 52), a * d0);
    addStraight(pick(6, 14));
    addTurn(pick(38, 52), -a * d0);
  } else if (open === 3) {
    // Drag strip into a big stop.
    addStraight(pick(80, 120));
    addTurn(pick(26, 34), pick(1.1, 1.4) * d0);
  } else {
    // Esses: left-right-left.
    for (let k = 0; k < 3; k++) {
      const dir = k % 2 ? -d0 : d0;
      addTurn(pick(55, 75), Math.min(pick(0.45, 0.65), roomFor(dir) - 0.02) * dir);
    }
  }
  addStraight(pick(15, 40));

  const hardCount = 2 + (r() < 0.45 ? 1 : 0);
  const hardAt: number[] = [];
  const first = Math.max(len + 60, 200);
  for (let k = 0; k < hardCount; k++) {
    const span = (TARGET_LENGTH - 260 - first) / hardCount;
    hardAt.push(Math.round(first + span * k + pick(0.05, 0.7) * span));
  }

  while (len < TARGET_LENGTH - 110) {
    if (hardAt.length && len >= hardAt[0]) {
      hardAt.shift();
      addStraight(pick(55, 90));
      const dir = heading <= 0 ? 1 : -1;
      const kind = r();
      const hairpinAngle = Math.min(pick(1.6, 2.5), roomFor(dir) - 0.02);
      if (kind < 0.4 && hairpinAngle >= 1.3) {
        addTurn(pick(19, 26), hairpinAngle * dir, true, "hairpin");
      } else if (kind < 0.7 && roomFor(dir) > 1.3) {
        // A bend that tightens: it starts gentle and closes up.
        const total = Math.min(pick(1.3, 1.9), roomFor(dir) - 0.02);
        const a1 = total * pick(0.35, 0.5);
        addTurn(pick(46, 60), a1 * dir, true, "tightens");
        addTurn(pick(20, 26), (total - a1) * dir, true, "tightens");
      } else {
        const a = Math.min(pick(0.65, 1.0), roomFor(dir) - 0.02);
        addTurn(pick(20, 28), a * dir, true, "sbend");
        addStraight(pick(4, 10));
        addTurn(pick(20, 28), -a * dir, true, "sbend");
      }
      addStraight(pick(35, 60));
      continue;
    }
    const roll = r();
    if (lastWasTurn && roll < straightP) {
      const sl = Math.round(roll < 0.06 ? pick(110, 150) : pick(25, 70));
      const jump = sl >= 110 && jumps < 2 && len > 250 && r() < 0.6;
      if (jump) jumps++;
      addStraight(sl, jump);
      continue;
    }
    const style = r();
    const tight = style < tightP;
    const sweep = style > 1 - sweepP;
    const radius = tight ? pick(28, 45) : sweep ? pick(95, 160) : pick(48, 85);
    let angle = tight ? pick(0.8, 1.5) : pick(0.45, 1.15);
    let dir = side();
    if (heading > 0.5 && r() < 0.75) dir = -1;
    if (heading < -0.5 && r() < 0.75) dir = 1;
    if (roomFor(dir) < 0.3) dir = -dir;
    angle = Math.min(angle, roomFor(dir));
    if (angle < 0.25) continue;
    addTurn(radius, angle * dir);
  }
  pieces.push({ kind: "straight", len: 110, jump: false });
  // Hilly or flat: each day gets its own amount of up and down.
  return finishTrack(day, layout, pieces, r, pick(0.35, 1.7));
}

/** Layout 3: more corners to brake for, and a road that opens up so there's more than one way through. */
function makeTrack3(day: string, layout: number): Track {
  const r = rng(hashSeed(`pepe-rally/layout${layout}/` + day));
  const pick = (a: number, b: number) => a + (b - a) * r();
  const side = () => (r() < 0.5 ? -1 : 1);
  const target = 1400;

  const pieces: Piece[] = [];
  let heading = 0;
  let len = 0;
  let jumps = 0;
  let lastWasTurn = false;
  const roomFor = (dir: number) => (dir > 0 ? MAX_HEADING - heading : MAX_HEADING + heading);
  const addTurn = (radius: number, angle: number, w: number, extra: { hard?: boolean; label?: HardKind; lanes?: boolean } = {}) => {
    pieces.push({ kind: "turn", radius: Math.round(radius), angle, w, ...extra });
    heading += angle;
    len += radius * Math.abs(angle);
    lastWasTurn = true;
  };
  const addStraight = (sl: number, w: number, jump = false) => {
    pieces.push({ kind: "straight", len: Math.round(sl), jump, w });
    len += Math.round(sl);
    lastWasTurn = false;
  };

  const flow = r();
  const tightP = 0.4 - 0.25 * flow;
  const sweepP = 0.15 + 0.3 * flow;
  const straightP = pick(0.14, 0.26);

  // The start: one of five openings.
  addStraight(pick(45, 80), WIDTH);
  const open = Math.floor(r() * 5);
  const d0 = side();
  if (open === 0) addTurn(pick(110, 160), pick(0.6, 1.0) * d0, pick(14, 18));
  else if (open === 1) addTurn(pick(28, 36), pick(1.1, 1.4) * d0, pick(15, 18));
  else if (open === 2) {
    const a = pick(0.55, 0.8);
    addTurn(pick(38, 52), a * d0, 15);
    addStraight(pick(6, 14), 15);
    addTurn(pick(38, 52), -a * d0, 15);
  } else if (open === 3) {
    addStraight(pick(60, 90), WIDTH);
    addTurn(pick(26, 34), pick(1.1, 1.4) * d0, pick(15, 18));
  } else
    for (let k = 0; k < 3; k++) {
      const dir = k % 2 ? -d0 : d0;
      addTurn(pick(55, 75), Math.min(pick(0.45, 0.65), roomFor(dir) - 0.02) * dir, pick(13, 17));
    }
  addStraight(pick(15, 35), WIDTH);

  // Four or five braking corners, spread over the track. The first is always a wide one with
  // both lanes, so every day has at least one real choice of line.
  const hardCount = 4 + (r() < 0.4 ? 1 : 0);
  const first = len + 40;
  const span = (target - 170 - first) / hardCount;
  const hardAt: number[] = [];
  for (let k = 0; k < hardCount; k++) hardAt.push(Math.round(first + span * (k + pick(0, 0.35))));
  let made = 0;

  while (len < target - 90 || hardAt.length) {
    if (hardAt.length && (len >= hardAt[0] || len >= target - 90)) {
      hardAt.shift();
      const dir = heading <= 0 ? 1 : -1;
      const room = roomFor(dir) - 0.02;
      const kind = r();
      const wide = made === 0 || r() < 0.5;
      made++;
      if (wide || kind < 0.3) {
        // Wide hairpin or square corner: swing out onto the carve lane, or dive through the deep snow.
        const angle = Math.min(pick(1.45, 2.4), room);
        const w = wide ? pick(21, 25) : pick(15, 18);
        addStraight(pick(45, 75), WIDTH);
        addTurn(wide ? pick(25, 31) : pick(19, 25), angle * dir, w, { hard: true, label: angle > 1.7 ? "hairpin" : "square", lanes: wide });
      } else if (kind < 0.6) {
        addStraight(pick(45, 75), WIDTH);
        const total = Math.min(pick(1.3, 1.9), room);
        const a1 = total * pick(0.35, 0.5);
        const w = pick(14, 18);
        addTurn(pick(46, 60), a1 * dir, w, { hard: true, label: "tightens" });
        addTurn(pick(20, 26), (total - a1) * dir, w, { hard: true, label: "tightens" });
      } else {
        // S-bend. On a wide one you can straighten the line right out.
        addStraight(pick(45, 75), WIDTH);
        const a = Math.min(pick(0.75, 1.1), room);
        const w = pick(14, 20);
        addTurn(pick(20, 28), a * dir, w, { hard: true, label: "sbend" });
        addStraight(pick(4, 10), w);
        addTurn(pick(20, 28), -a * dir, w, { hard: true, label: "sbend" });
      }
      addStraight(pick(25, 45), pick(13, 16));
      continue;
    }
    const roll = r();
    if (lastWasTurn && roll < straightP) {
      const sl = Math.round(roll < 0.06 ? pick(110, 140) : pick(25, 60));
      const jump = sl >= 110 && jumps < 2 && len > 250 && r() < 0.6;
      if (jump) jumps++;
      addStraight(sl, jump ? 15 : pick(12, 16), jump);
      continue;
    }
    const style = r();
    const tight = style < tightP;
    const sweep = style > 1 - sweepP;
    const radius = tight ? pick(28, 45) : sweep ? pick(95, 160) : pick(48, 85);
    let angle = tight ? pick(0.8, 1.4) : pick(0.45, 1.1);
    let dir = side();
    if (heading > 0.5 && r() < 0.75) dir = -1;
    if (heading < -0.5 && r() < 0.75) dir = 1;
    if (roomFor(dir) < 0.3) dir = -dir;
    angle = Math.min(angle, roomFor(dir));
    if (angle < 0.25) continue;
    addTurn(radius, angle * dir, sweep ? pick(15, 20) : pick(12.5, 17));
  }
  pieces.push({ kind: "straight", len: 110, jump: false, w: WIDTH });
  return finishTrack(day, layout, pieces, r, pick(0.35, 1.7));
}

/** Turn the list of pieces into a sampled track with hills, banking and checkpoints. */
function finishTrack(day: string, layout: number, pieces: Piece[], r: () => number, hilliness: number): Track {
  const pick = (a: number, b: number) => a + (b - a) * r();
  // 2. Walk the pieces and sample the centre line.
  const xs: number[] = [0];
  const zs: number[] = [0];
  const hs: number[] = [0];
  const ks: number[] = [0];
  const turns: Turn[] = [];
  const jumpAt: number[] = [];
  const lanes: Lane[] = [];
  const ws: number[] = [WIDTH];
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
      for (let i = 0; i < n; i++) {
        step(0);
        ws.push(p.w ?? WIDTH);
      }
    } else {
      const arc = p.radius * Math.abs(p.angle);
      const n = Math.max(2, Math.round(arc / DS));
      const s0 = (xs.length - 1) * DS;
      for (let i = 0; i < n; i++) {
        step(p.angle / n);
        ws.push(p.w ?? WIDTH);
      }
      const turn: Turn = { s0, s1: (xs.length - 1) * DS, dir: p.angle > 0 ? 1 : -1, radius: p.radius, hard: !!p.hard };
      if (p.label) turn.kind = p.label;
      turns.push(turn);
      if (p.lanes) {
        lanes.push({ kind: "carve", s0: s0 - 6, s1: turn.s1 + 6, side: -turn.dir, width: 5.5 });
        // The deep snow sits on the apex, leaving the way in and out clear.
        const mid = (s0 + turn.s1) / 2;
        const reach = Math.min(16, (turn.s1 - s0) * 0.3);
        lanes.push({ kind: "powder", s0: mid - reach, s1: mid + reach, side: turn.dir, width: 6 });
      }
    }
  }
  const n = xs.length;
  const length = (n - 1) * DS;

  // 3. Rolling hills, plus a ramp before each jump.
  const hills: [number, number, number][] = [];
  for (let i = 0; i < 3; i++) hills.push([(pick(3, 7) * hilliness) / (i + 1), pick(260, 520) / (i + 1), pick(0, 6.283)]);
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

  // Widths blend into each other over about 30 m, so the barriers curve in and out.
  const w = new Float64Array(n).fill(WIDTH);
  if (layout >= 3)
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = i - 8; j <= i + 8; j++) sum += ws[clamp(j, 0, n - 1)];
      w[i] = sum / 17;
    }
  const finish = length - 70;
  const checkpoints: number[] = [];
  const CP = 5;
  for (let k = 1; k < CP; k++) checkpoints.push(Math.round((finish * k) / CP));
  checkpoints.push(finish);

  return {
    day,
    rules: rulesFor(day),
    layout,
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
    lanes,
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
