import { describe, expect, it } from "vitest";
import { COUNTDOWN, DURATION, HZ, RADIUS, type Battle, type Input } from "./model";
import {
  BODY_RADIUS, HOP_COOLDOWN, HOP_TIME, PUNCH_COOLDOWN, REACH, STUN_TIME,
  WALK_SPEED, WINDUP, createBattle, step,
} from "./sim";

const idle: Input = { x: 0, y: 0, punch: false, hop: false };
const jab = { ...idle, punch: true };
const hop = { ...idle, hop: true };
const move = (x: number, y: number) => ({ ...idle, x, y });

function run(b: Battle, ticks: number, inputs: Input[] = []) {
  for (let i = 0; i < ticks; i++) step(b, inputs);
}

function ring(...positions: [number, number][]) {
  const b = createBattle(positions.length);
  b.t = 0;
  positions.forEach(([x, y], i) => Object.assign(b.bodies[i], { x, y }));
  return b;
}

describe("Pepe Punch simulation", () => {
  it("starts separated, facing inward, and ignores all inputs during the countdown", () => {
    expect(() => createBattle(1)).toThrow();
    expect(() => createBattle(5)).toThrow();
    for (const n of [2, 3, 4]) {
      const b = createBattle(n);
      run(b, COUNTDOWN, [{ ...jab, x: 1 }, hop]);
      expect(b).toEqual({ ...createBattle(n), t: 0 });
      for (const p of b.bodies) {
        expect(p.fx * p.x + p.fy * p.y).toBeLessThan(0);
        for (const q of b.bodies) {
          if (p !== q) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(REACH);
        }
      }
    }
  });

  it("accelerates, caps diagonals, retains analog speed and brakes after release", () => {
    const b = ring([0, 0], [-170, 0]);
    const [p, q] = b.bodies;
    const input = [move(1, 1), move(-0.5, 0)];
    step(b, input);
    expect(p.vx).toBeGreaterThan(0);
    expect(Math.hypot(p.vx, p.vy)).toBeLessThan(WALK_SPEED);
    run(b, 29, input);
    expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(WALK_SPEED);
    expect(q.vx).toBeCloseTo(-WALK_SPEED / 2);
    run(b, 30);
    expect(p.vx).toBeCloseTo(0);
  });

  it("separates overlapping players and permits a simultaneous trade", () => {
    const b = ring([0, 0], [0, 0]);
    const [left, right] = b.bodies;
    step(b, [jab, jab]);
    expect(right.x - left.x).toBeCloseTo(2 * BODY_RADIUS);
    run(b, WINDUP - 1);
    expect(left.hits + right.hits).toBe(0);
    step(b, []);
    expect([left.hits, right.hits]).toEqual([1, 1]);
    expect(left.vx).toBeLessThan(0);
    expect(right.vx).toBe(-left.vx);
  });

  it("assists moving punches forward, auto-aims while idle and respects reach", () => {
    const b = ring([0, 0], [-120, 0], [150, 80]);
    step(b, [{ ...jab, x: 1 }]);
    expect(b.bodies[0].ay).toBeGreaterThan(0);
    run(b, WINDUP);
    expect(b.bodies.map(p => p.lastHit)).toEqual([null, null, 0]);
    const stationary = ring([0, 0], [-120, 0], [150, 80]);
    step(stationary, [jab]);
    run(stationary, WINDUP);
    expect(stationary.bodies.map(p => p.lastHit)).toEqual([null, 0, null]);
    const miss = ring([0, 0], [REACH + 1, 0]);
    step(miss, [jab]);
    run(miss, WINDUP);
    expect(miss.bodies[0].hits).toBe(0);
  });

  it("lets a well-timed hop dodge a locked punch, then enforces both cooldowns", () => {
    const b = ring([-80, 0], [80, 0]);
    const [left, right] = b.bodies;
    step(b, [jab]);
    run(b, WINDUP - 1);
    step(b, [jab, { ...hop, x: -1 }]);
    expect(left.hits).toBe(0);
    expect(right.hitAt).toBe(-999);
    const hopAt = right.hopAt;
    run(b, HOP_TIME, [jab, hop]);
    expect(right.hopAt).toBe(hopAt);
    run(b, PUNCH_COOLDOWN - b.t, [jab]);
    expect(left.swingAt).toBe(1);
    step(b, [jab]);
    expect(left.swingAt).toBe(1 + PUNCH_COOLDOWN);
    run(b, hopAt + HOP_COOLDOWN - b.t, [idle, hop]);
    expect(right.hopAt).toBe(hopAt + HOP_COOLDOWN);
  });

  it("interrupts a later swing and keeps hit momentum despite input during stun", () => {
    const b = ring([-65, 0], [65, 0]);
    const [left, right] = b.bodies;
    step(b, [jab]);
    step(b, [idle, jab]);
    run(b, WINDUP - 1);
    expect(right.lastHit).toBe(0);
    run(b, STUN_TIME - 1, [idle, { ...hop, x: -1 }]);
    expect(right.hopAt).toBe(-999);
    expect(right.x).toBeGreaterThan(160);
    expect(right.vx).toBeGreaterThan(0);
    expect(left.lastHit).toBeNull();
  });

  it("increases knockback late in the match", () => {
    const early = ring([-80, 0], [80, 0]);
    const late = ring([-80, 0], [80, 0]);
    late.t = 20 * HZ;
    for (const b of [early, late]) {
      step(b, [jab]);
      run(b, WINDUP);
    }
    expect(late.bodies[1].vx).toBeGreaterThan(early.bodies[1].vx);
  });

  it("credits a ring-out once, awards the last frog and freezes the result", () => {
    const b = ring([150, 0], [305, 0]);
    step(b, [jab]);
    run(b, HZ);
    expect(b.bodies[1].outAt).not.toBeNull();
    expect(b.bodies[0]).toMatchObject({ hits: 1, kos: 1 });
    expect(b.winners).toEqual([0]);
    const snapshot = structuredClone(b);
    run(b, HZ, [jab, hop]);
    expect(b).toEqual(snapshot);
  });

  it("keeps the remaining fight live after a fall and ignores eliminated players", () => {
    const b = ring([RADIUS, 0], [0, 90], [0, -90]);
    step(b, [move(1, 0)]);
    expect(b.winners).toBeNull();
    const fallen = { ...b.bodies[0] };
    expect(fallen.outAt).toBe(1);
    run(b, 30, [{ ...jab, x: -1 }]);
    expect(b.bodies[0]).toEqual(fallen);
    expect(b.bodies.every(p => p.kos === 0)).toBe(true);
  });

  it("preserves simultaneous falls as a wipe and shares survival at the bell", () => {
    const wipe = ring([-RADIUS, 0], [RADIUS, 0]);
    step(wipe, [move(-1, 0), move(1, 0)]);
    expect(wipe.winners).toEqual([]);
    const tie = ring([0, -65], [0, 65], [RADIUS - 1, 0]);
    run(tie, DURATION - 1);
    expect(tie.radius).toBeLessThan(RADIUS);
    expect(tie.bodies[2].outAt).not.toBeNull();
    expect(tie.winners).toBeNull();
    step(tie, []);
    expect(tie.winners).toEqual([0, 1]);
  });
});
