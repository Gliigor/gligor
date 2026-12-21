import { COUNTDOWN, DURATION, HZ, RADIUS, type Battle, type Body, type Input } from "./model";

export const BODY_RADIUS = 53;
export const REACH = 210;
export const WINDUP = 10;
export const PUNCH_COOLDOWN = 34;
export const HOP_TIME = 16;
export const HOP_COOLDOWN = 96;
export const STUN_TIME = 14;
export const WALK_SPEED = 5; // pixels per tick
const SHRINK_TIME = 12 * HZ;
const FINAL_RADIUS = 178;
const IDLE: Input = { x: 0, y: 0, punch: false, hop: false };

export function createBattle(seats: number): Battle {
  if (!Number.isInteger(seats) || seats < 2 || seats > 4) throw new RangeError("Need 2 to 4 fighters.");
  const bodies = Array.from({ length: seats }, (_, seat) => {
    const angle = seat * 2 * Math.PI / seats;
    const fx = -Math.sin(angle), fy = -Math.cos(angle);
    return {
      x: -215 * fx, y: -215 * fy, vx: 0, vy: 0,
      fx, fy, ax: fx, ay: fy,
      swingAt: -999, hopAt: -999, hitAt: -999, outAt: null,
      lastHit: null, hits: 0, kos: 0,
    };
  });
  return { bodies, radius: RADIUS, t: -COUNTDOWN, winners: null };
}

// Stationary punches track the closest rival. While moving, assist within a
// forward cone. Lock the aim at windup so a well-timed sidestep still works.
function windUp(p: Body, others: Body[], moving: boolean, t: number) {
  p.swingAt = t;
  p.ax = p.fx;
  p.ay = p.fy;
  let nearest = Infinity;
  for (const q of others) {
    if (q === p || q.outAt !== null) continue;
    const dx = q.x - p.x, dy = q.y - p.y;
    const d = Math.hypot(dx, dy);
    if (!d || d >= nearest || (moving && dx * p.fx + dy * p.fy < d * 0.57)) continue;
    p.ax = dx / d;
    p.ay = dy / d;
    nearest = d;
  }
}

function move(p: Body, t: number, input: Input) {
  if (t - p.hitAt < STUN_TIME) {
    p.vx *= 0.945;
    p.vy *= 0.945;
  } else if (t - p.hopAt >= HOP_TIME) {
    const strength = Math.hypot(input.x, input.y);
    const moving = strength >= 0.05;
    const busy = t - p.swingAt < WINDUP + 6;
    if (moving && !busy) {
      p.fx = input.x / strength;
      p.fy = input.y / strength;
    }
    if (input.hop && !busy && t - p.hopAt >= HOP_COOLDOWN) {
      const r = Math.hypot(p.x, p.y);
      if (!moving && r > 0) {
        p.fx = -p.x / r;
        p.fy = -p.y / r;
      }
      p.hopAt = t;
      p.vx = p.fx * 7;
      p.vy = p.fy * 7;
    } else {
      const speed = moving ? WALK_SPEED * (busy ? 0.45 : 1) / Math.max(1, strength) : 0;
      p.vx += (input.x * speed - p.vx) * 0.3;
      p.vy += (input.y * speed - p.vy) * 0.3;
    }
  }
  p.x += p.vx;
  p.y += p.vy;
}

function separate(bodies: Body[], t: number) {
  // Two short passes also settle a fighter landing in a crowd.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (a.outAt !== null || t - a.hopAt < HOP_TIME) continue;
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        if (b.outAt !== null || t - b.hopAt < HOP_TIME) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const distance = Math.hypot(dx, dy);
        if (distance >= BODY_RADIUS * 2) continue;
        const offset = BODY_RADIUS - distance / 2;
        const x = distance ? dx / distance * offset : offset;
        const y = distance ? dy / distance * offset : 0;
        a.x -= x;
        a.y -= y;
        b.x += x;
        b.y += y;
      }
    }
  }
}

// A glove stops at its first target. Test every glove against the same poses
// before applying any impulse, so two simultaneous punches can trade.
function strike(bodies: Body[], t: number) {
  const hits: { from: number; target: Body }[] = [];
  bodies.forEach((p, from) => {
    if (p.outAt !== null || t - p.swingAt !== WINDUP || p.hitAt >= p.swingAt) return;
    let target: Body | undefined;
    let nearest = REACH;
    for (const q of bodies) {
      if (p === q || q.outAt !== null || t - q.hopAt < HOP_TIME) continue;
      const dx = q.x - p.x, dy = q.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > nearest || dx * p.ax + dy * p.ay <= 0) continue;
      if (Math.abs(dx * p.ay - dy * p.ax) > BODY_RADIUS + 24) continue;
      target = q;
      nearest = d;
    }
    if (target) hits.push({ from, target });
  });
  // Softer openings leave room for a recovery. The punch reaches full
  // strength just before the pond starts closing in.
  const knockback = 13 + 4 * Math.min(1, t / (20 * HZ));
  for (const { from, target } of hits) {
    const p = bodies[from];
    p.hits++;
    // Opposing hits on the same tick can cancel each other's momentum.
    if (target.hitAt !== t) target.vx = target.vy = 0;
    target.vx += p.ax * knockback;
    target.vy += p.ay * knockback;
    target.hitAt = t;
    target.lastHit = from;
  }
}

/** Advance one fixed tick on the host. Callers own snapshots of the mutable battle. */
export function step(battle: Battle, inputs: Input[]): void {
  if (battle.winners !== null) return;
  const t = ++battle.t;
  if (t <= 0) return;
  const { bodies } = battle;
  const shrink = Math.max(0, 1 - (DURATION - t) / SHRINK_TIME);
  battle.radius = RADIUS - (RADIUS - FINAL_RADIUS) * shrink;
  bodies.forEach((p, i) => {
    if (p.outAt === null) move(p, t, inputs[i] ?? IDLE);
  });
  separate(bodies, t);
  let alive = 0;
  for (const p of bodies) {
    if (p.outAt !== null) continue;
    if (Math.hypot(p.x, p.y) > battle.radius) {
      p.outAt = t;
      if (p.lastHit !== null && t - p.hitAt <= HZ) bodies[p.lastHit].kos++;
    } else {
      alive++;
    }
  }
  bodies.forEach((p, i) => {
    const input = inputs[i];
    if (p.outAt !== null || !input?.punch || t - p.swingAt < PUNCH_COOLDOWN ||
        t - p.hopAt < HOP_TIME || t - p.hitAt < STUN_TIME) return;
    windUp(p, bodies, Math.hypot(input.x, input.y) >= 0.05, t);
  });
  strike(bodies, t);
  if (alive <= 1 || t >= DURATION) {
    battle.winners = bodies.flatMap((p, i) => p.outAt === null ? [i] : []);
  }
}
