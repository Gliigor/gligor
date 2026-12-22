/**
 * The car. A fixed 60 steps per second and deterministic maths, so feeding the
 * same key presses always gives exactly the same drive. That's what makes runs
 * replayable (ghosts) and lets the server check a leaderboard time.
 *
 * Arcade rules: the car can't roll over and grips well with a little slide on
 * the snow. Crash barriers line the road: brushing one costs speed, hitting one
 * head-on nearly stops you, so the clean line is the fast line.
 */
import { DS, Lane, Track } from "./track";
import { clamp, dcos, dsin, wrap } from "./dmath";

export const HZ = 60;
export const DT = 1 / HZ;

export const KEY_UP = 1;
export const KEY_DOWN = 2;
export const KEY_LEFT = 4;
export const KEY_RIGHT = 8;
/**
 * Back to the last checkpoint, at the speed and angle the car had there. The clock keeps
 * running, so this can never make a run faster. Saved as "r" in a run, next to the 16
 * combinations of driving keys.
 */
export const KEY_RESPAWN = 16;

/**
 * The rules version a day's runs are made under. Bump (via rulesFor in track.ts)
 * whenever the physics or the track generator change: runs made under other
 * rules can't be replayed, so each version gets its own leaderboard.
 */
export { rulesFor } from "./track";

const G = 24;
/** Most the tyres can push at low speed (m/s²). */
const TRACTION = 16;
/** Engine power per kg: pull fades as speed rises, so top speed takes a long straight. */
const POWER = 200;
/** Air drag: sets the top speed (about 200 km/h). */
const AIR = 0.001;
const ROLL = 0.4;
const BRAKE = 25;
/** Rules 5: full braking in a straight line, less while steering (you can't do both at once). */
const BRAKE_STRAIGHT = 30;
const BRAKE_TURNING = 18;
/** Rules 5: after touching a barrier the car pulls away more slowly for a moment. */
const STICK_TICKS = 30;
const STICK_POWER = 0.45;
/** Rules 6: steering costs speed. Engine pull drops and the tyres scrub while turned. */
const STEER_POWER_LOSS = 0.5;
const STEER_SCRUB = 0.09;
/** Rules 7: a softer steering cost. The scrub stops growing above V7_SCRUB_CAP m/s, so steering at speed isn't punished harder. */
const V7_POWER_LOSS = 0.4;
const V7_SCRUB = 0.07;
const V7_SCRUB_CAP = 25;
/** Rules 8: how much harder the car turns on a carve lane, and the drag of deep snow (m/s², at speed). */
const CARVE_TURN = 1.3;
const POWDER_DRAG = 7;
const REVERSE = 12;
const REV_MAX = 14;
const STEER = 2.7;
/** Share of sideways speed kept each step on the ground: lower = more grip. */
const SLIDE_KEEP = 0.86;
const CAR_HALF = 1.1;
/** Speed kept per step while scraping a barrier (about 40% per second). */
const SCRAPE_KEEP = 0.985;
/** Extra speed lost along the barrier per m/s of impact into it. */
const IMPACT_LOSS = 1.1;

/** Everything that decides how the car moves on from here. */
type Motion = Pick<
  Car,
  "x" | "z" | "y" | "vx" | "vz" | "vy" | "heading" | "ground" | "seg" | "s" | "lat" | "surface" | "bump" | "wall" | "stick" | "landed" | "steer"
>;

const motion = (c: Car): Motion => ({
  x: c.x,
  z: c.z,
  y: c.y,
  vx: c.vx,
  vz: c.vz,
  vy: c.vy,
  heading: c.heading,
  ground: c.ground,
  seg: c.seg,
  s: c.s,
  lat: c.lat,
  surface: c.surface,
  bump: 0,
  wall: c.wall,
  stick: c.stick,
  landed: 0,
  steer: c.steer,
});

export interface Car {
  tick: number;
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  vy: number;
  heading: number;
  ground: boolean;
  /** Index of the track sample just behind the car. */
  seg: number;
  /** Metres along the track. */
  s: number;
  /** Sideways offset from the centre line, positive = right. */
  lat: number;
  nextCp: number;
  /** Tick each checkpoint was reached. */
  splits: number[];
  /** Speed (m/s) at each checkpoint, for display only. */
  splitSpeeds: number[];
  finished: number | null;
  /**
   * The finish time in ticks, to a thousandth of a tick. Rules 6 and later work out when the
   * car crossed the line between two steps, so times aren't stuck on 1/60 s steps.
   */
  exact: number | null;
  /**
   * When each checkpoint was crossed, to a thousandth of a tick. For display only:
   * `splits` stays on whole ticks because practice runs use it to pick key presses.
   */
  exactSplits: number[];
  /** The special surface under the car, if any (rules 8). */
  surface: Lane["kind"] | null;
  /** Set for one step when the car hits a barrier, with the impact speed (for sound/shake). */
  bump: number;
  /** True while the car touches a barrier. */
  wall: boolean;
  /** Steps left of reduced pull after touching a barrier (rules 5). */
  stick: number;
  /** Set for one step on landing, with the landing speed. */
  landed: number;
  steer: number;
  /** The car as it passed the last checkpoint, and the copium time then. */
  atCp: (Motion & { clean: number }) | null;
  /** Ticks thrown away by going back to checkpoints: the copium time is the clock minus this. */
  lost: number;
  respawns: number;
}

export function newCar(t: Track): Car {
  return {
    tick: 0,
    x: t.x[0] + 12 * dcos(t.h[0]),
    z: t.z[0] + 12 * dsin(t.h[0]),
    y: t.y[6],
    vx: 0,
    vz: 0,
    vy: 0,
    heading: t.h[0],
    ground: true,
    seg: 6,
    s: 12,
    lat: 0,
    nextCp: 0,
    splits: [],
    splitSpeeds: [],
    finished: null,
    exact: null,
    exactSplits: [],
    surface: null,
    bump: 0,
    wall: false,
    stick: 0,
    landed: 0,
    steer: 0,
    atCp: null,
    lost: 0,
    respawns: 0,
  };
}

export const speedOf = (c: Car) => Math.sqrt(c.vx * c.vx + c.vz * c.vz);
export const forwardSpeed = (c: Car) => c.vx * dcos(c.heading) + c.vz * dsin(c.heading);

/** Where a point sits relative to the track: segment, distance along it, offset, and the road there. */
export function locate(t: Track, x: number, z: number, hint: number) {
  let i = clamp(hint, 0, t.n - 2);
  let along = 0;
  let dir = 0;
  for (let guard = 0; guard < 400; guard++) {
    const h = t.h[i];
    along = (x - t.x[i]) * dcos(h) + (z - t.z[i]) * dsin(h);
    if (along >= DS && i < t.n - 2 && dir >= 0) {
      dir = 1;
      i++;
    } else if (along < 0 && i > 0 && dir <= 0) {
      dir = -1;
      i--;
    } else break;
  }
  const f = clamp(along / DS, 0, 1);
  const hd = t.h[i] + (t.h[i + 1] - t.h[i]) * f;
  // Offset from the true centre between the two samples.
  const cx = t.x[i] + (t.x[i + 1] - t.x[i]) * f;
  const cz = t.z[i] + (t.z[i + 1] - t.z[i]) * f;
  const lat = -(x - cx) * dsin(hd) + (z - cz) * dcos(hd);
  const y = t.y[i] + (t.y[i + 1] - t.y[i]) * f;
  const bank = t.bank[i] + (t.bank[i + 1] - t.bank[i]) * f;
  const w = t.w[i] + (t.w[i + 1] - t.w[i]) * f;
  const grade = (t.y[i + 1] - t.y[i]) / DS;
  return { i, s: i * DS + along, lat, heading: hd, y, bank, w, grade };
}

/** The special lane at this spot on the road, if any. */
export function laneAt(t: Track, s: number, lat: number, w: number): Lane["kind"] | null {
  for (const l of t.lanes) if (s >= l.s0 && s <= l.s1 && lat * l.side >= w / 2 - l.width) return l.kind;
  return null;
}

/** Ground height at a sideways offset: the road banks down towards the inside of a corner. */
export const groundAt = (y: number, bank: number, lat: number) => y - bank * lat;

/** Advance the car by one step with the given keys. */
export function step(t: Track, c: Car, keys: number): void {
  if (keys & KEY_RESPAWN && c.atCp && c.finished === null) {
    const { clean, ...state } = c.atCp;
    Object.assign(c, state);
    c.tick++;
    c.lost = c.tick - clean;
    c.respawns++;
    return;
  }
  const sBefore = c.s;
  c.bump = 0;
  c.wall = false;
  if (c.stick > 0) c.stick--;
  c.landed = 0;
  // After the line: hands off, and the car coasts to a stop (never reverses).
  const done = c.finished !== null;
  if (done) keys = 0;
  const up = (keys & KEY_UP) !== 0;
  const down = (keys & KEY_DOWN) !== 0;
  const steerIn = ((keys & KEY_RIGHT) !== 0 ? 1 : 0) - ((keys & KEY_LEFT) !== 0 ? 1 : 0);
  // Steering eases in and out rather than snapping, which feels smoother on a keyboard.
  c.steer += clamp(steerIn - c.steer, -0.16, 0.16);

  const ch = dcos(c.heading);
  const sh = dsin(c.heading);
  let vf = c.vx * ch + c.vz * sh;
  let vl = -c.vx * sh + c.vz * ch;
  const here = locate(t, c.x, c.z, c.seg);

  c.surface = t.rules >= 8 && c.ground ? laneAt(t, here.s, here.lat, here.w) : null;
  const carve = c.surface === "carve";

  if (c.ground) {
    let a = 0;
    const v5 = t.rules >= 5;
    const steerAbs = c.steer < 0 ? -c.steer : c.steer;
    const brake = v5 ? BRAKE_STRAIGHT - (BRAKE_STRAIGHT - BRAKE_TURNING) * steerAbs : BRAKE;
    const v6 = t.rules >= 6;
    const v7 = t.rules >= 7;
    const powerLoss = carve ? 0 : v7 ? V7_POWER_LOSS : STEER_POWER_LOSS;
    if (up && !down)
      a = vf < -0.5 ? brake : clamp(POWER / (vf > 1 ? vf : 1), 0, TRACTION) * (v5 && c.stick > 0 ? STICK_POWER : 1) * (v6 ? 1 - powerLoss * steerAbs : 1);
    else if (down && !up) a = vf > 0.5 ? -brake : -REVERSE * (1 + vf / REV_MAX);
    // Rolling resistance and air drag.
    a -= AIR * vf * (vf < 0 ? -vf : vf) + (vf > 0.2 ? ROLL : vf < -0.2 ? -ROLL : vf * 2);
    // Rules 6: turned wheels scrub off speed, more the faster you go.
    if (v7) {
      if (vf > 0 && !carve) a -= V7_SCRUB * steerAbs * (vf < V7_SCRUB_CAP ? vf : V7_SCRUB_CAP);
    } else if (v6 && vf > 0) a -= STEER_SCRUB * steerAbs * vf;
    // Deep snow drags, but it can't stop you: the pull fades out at a crawl.
    if (c.surface === "powder") a -= POWDER_DRAG * clamp(vf / 12, -1, 1);
    // Hills: uphill slows you, downhill speeds you up.
    a -= G * here.grade * 0.85;
    vf += a * DT;
    if (!up && !down && vf > -0.3 && vf < 0.3) vf = 0;
    if (done) vf = vf > 0 ? Math.max(0, vf - 14 * DT) : Math.min(0, vf + 14 * DT);

    const sp = vf < 0 ? -vf : vf;
    const turnRate = (STEER * clamp(sp / 7, 0, 1)) / (1 + sp / 18) * (carve ? CARVE_TURN : 1);
    c.heading += c.steer * turnRate * (vf < 0 ? -1 : 1) * DT;
    // Banked corners pull you towards the inside a little.
    vl += G * here.bank * 0.35 * DT;
    vl *= SLIDE_KEEP;
  } else {
    // In the air: rules 6 and later lock the steering until you land.
    if (t.rules < 6) c.heading += c.steer * 0.9 * DT;
    vf *= 0.9995;
  }

  const nh = dcos(c.heading);
  const nsn = dsin(c.heading);
  c.vx = nh * vf - nsn * vl;
  c.vz = nsn * vf + nh * vl;
  c.x += c.vx * DT;
  c.z += c.vz * DT;

  // Where are we on the road now?
  let at = locate(t, c.x, c.z, here.i);
  const half = at.w / 2 - CAR_HALF;
  if (at.lat > half || at.lat < -half) {
    const lim = at.lat > 0 ? half : -half;
    const over = at.lat - lim;
    const nx = -dsin(at.heading);
    const nz = dcos(at.heading);
    c.x -= nx * over;
    c.z -= nz * over;
    const vn = c.vx * nx + c.vz * nz;
    if ((over > 0 && vn > 0) || (over < 0 && vn < 0)) {
      const hit = vn < 0 ? -vn : vn;
      // Kill the speed into the barrier (with a small bounce)...
      c.vx -= nx * vn * 1.15;
      c.vz -= nz * vn * 1.15;
      // ...and lose speed along it too: the harder the hit, the bigger the loss.
      const sp = Math.sqrt(c.vx * c.vx + c.vz * c.vz);
      if (sp > 0.01) {
        const keep = clamp((sp - hit * IMPACT_LOSS) / sp, 0.1, 1);
        c.vx *= keep;
        c.vz *= keep;
      }
      c.bump = hit;
    }
    // Scraping along a barrier drags you down.
    c.vx *= SCRAPE_KEEP;
    c.vz *= SCRAPE_KEEP;
    c.wall = true;
    if (t.rules >= 5) c.stick = STICK_TICKS;
    const diff = wrap(at.heading - c.heading);
    if (diff < 1.4 && diff > -1.4) c.heading += diff * 0.02;
    at = locate(t, c.x, c.z, at.i);
  }
  // A wall behind the start.
  if (at.s < 2) {
    const back = 2 - at.s;
    c.x += dcos(at.heading) * back;
    c.z += dsin(at.heading) * back;
    const vt = c.vx * dcos(at.heading) + c.vz * dsin(at.heading);
    if (vt < 0) {
      c.vx -= dcos(at.heading) * vt;
      c.vz -= dsin(at.heading) * vt;
    }
    at = locate(t, c.x, c.z, at.i);
  }

  // Up and down.
  const g = groundAt(at.y, at.bank, at.lat);
  if (c.ground) {
    const free = c.y + (c.vy - G * DT) * DT;
    if (free > g + 0.06) {
      c.ground = false;
      c.vy -= G * DT;
      c.y = free;
    } else {
      c.vy = clamp((g - c.y) / DT, -30, 16);
      c.y = g;
    }
  } else {
    c.vy -= G * DT;
    c.y += c.vy * DT;
    if (c.y <= g) {
      c.landed = -c.vy;
      c.y = g;
      c.vy = 0;
      c.ground = true;
    }
  }

  c.seg = at.i;
  c.s = at.s;
  c.lat = at.lat;
  c.tick++;
  if (c.finished === null) {
    while (c.nextCp < t.checkpoints.length && c.s >= t.checkpoints[c.nextCp]) {
      c.splits.push(c.tick);
      const gate = c.s - sBefore;
      const part = gate > 1e-9 ? clamp((t.checkpoints[c.nextCp] - sBefore) / gate, 0, 1) : 1;
      c.exactSplits.push(Math.round((c.tick - 1 + part) * 1000) / 1000);
      c.splitSpeeds.push(Math.sqrt(c.vx * c.vx + c.vz * c.vz));
      c.nextCp++;
      c.atCp = { ...motion(c), clean: c.tick - c.lost };
    }
    if (c.nextCp >= t.checkpoints.length) {
      c.finished = c.tick;
      c.exact = c.tick;
      if (t.rules >= 6) {
        // Where between the last two steps did the car cross the line?
        const line = t.checkpoints[t.checkpoints.length - 1];
        const moved = c.s - sBefore;
        const frac = moved > 1e-9 ? clamp((line - sBefore) / moved, 0, 1) : 1;
        c.exact = Math.round((c.tick - 1 + frac) * 1000) / 1000;
      }
    }
  }
}

/** Longest run the server will replay: 6 minutes. */
export const MAX_TICKS = HZ * 360;

/** Play back a run from its key presses. Returns the finish tick, or null if it never finishes. */
export function replay(
  t: Track,
  inputs: Uint8Array,
): { finished: number | null; exact: number | null; splits: number[]; exactSplits: number[]; splitSpeeds: number[] } {
  const c = newCar(t);
  const n = Math.min(inputs.length, MAX_TICKS);
  for (let i = 0; i < n && c.finished === null; i++) step(t, c, inputs[i]);
  return { finished: c.finished, exact: c.exact, splits: c.splits, exactSplits: c.exactSplits, splitSpeeds: c.splitSpeeds };
}

/** Pack key presses as "key:count" runs, e.g. "1:240.9:30.1:12". */
export function encodeInputs(inputs: ArrayLike<number>): string {
  const out: string[] = [];
  let i = 0;
  while (i < inputs.length) {
    const k = inputs[i];
    let j = i + 1;
    while (j < inputs.length && inputs[j] === k) j++;
    out.push(`${k === KEY_RESPAWN ? "r" : k.toString(16)}:${j - i}`);
    i = j;
  }
  return out.join(".");
}

export function decodeInputs(s: string, limit = MAX_TICKS): Uint8Array | null {
  if (!/^[0-9a-fr]:\d{1,5}(\.[0-9a-fr]:\d{1,5})*$/.test(s)) return null;
  const parts = s.split(".");
  let total = 0;
  for (const p of parts) total += +p.slice(2);
  if (total > limit) return null;
  const out = new Uint8Array(total);
  let i = 0;
  for (const p of parts) {
    const k = p[0] === "r" ? KEY_RESPAWN : parseInt(p[0], 16);
    const n = +p.slice(2);
    out.fill(k, i, i + n);
    i += n;
  }
  return out;
}

/** m:ss.ffff — four decimals (ten-thousandths of a second). */
export const formatTime = (ticks: number) => {
  const tt = Math.round((ticks * 10000) / HZ);
  const m = Math.floor(tt / 600000);
  const s = Math.floor((tt % 600000) / 10000);
  const r = tt % 10000;
  return `${m}:${String(s).padStart(2, "0")}.${String(r).padStart(4, "0")}`;
};
/** A gap in seconds with four decimals, e.g. "0.4167". */
export const formatGap = (ticks: number) => (Math.abs(ticks) / HZ).toFixed(4);
