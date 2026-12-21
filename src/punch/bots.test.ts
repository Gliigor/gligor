import { afterEach, describe, expect, it, vi } from "vitest";
import { botInput, botName } from "./bots";
import { createBattle, REACH, WALK_SPEED, WINDUP } from "./sim";

function duel() {
  const s = createBattle(2);
  s.t = 120;
  Object.assign(s.bodies[0], { x: 0, y: 0 });
  Object.assign(s.bodies[1], { x: 150, y: 0, ax: -1, ay: 0 });
  return s;
}

describe("Pepe Punch bots", () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it("keeps names distinct even when a player has taken one", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const names = ["biff"];
    while (names.length < 4) names.push(botName(names));
    expect(new Set(names.map(n => n.toLowerCase())).size).toBe(4);
  });

  it("stays idle through the countdown, hit stun, elimination and the result", () => {
    const s = createBattle(2);
    const idle = { x: 0, y: 0, punch: false, hop: false };
    expect(botInput(s, 0, "easy")).toEqual(idle);
    s.t = 42;
    s.bodies[0].hitAt = 40;
    expect(botInput(s, 0, "normal")).toEqual(idle);
    s.t = 120;
    s.bodies[0].outAt = 90;
    expect(botInput(s, 0, "hard")).toEqual(idle);
    s.winners = [1];
    expect(botInput(s, 1, "hard")).toEqual(idle);
  });

  it("ignores eliminated rivals and waits between swings", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const s = duel();
    s.bodies.push({ ...s.bodies[1], x: -110, outAt: 90 });
    expect(botInput(s, 0, "normal")).toMatchObject({ punch: true, x: 1, hop: false });
    s.bodies[0].swingAt = s.t - 5;
    expect(botInput(s, 0, "normal").punch).toBe(false);
  });

  it("only anticipates a rushing opponent on higher difficulty", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const s = duel();
    s.bodies[1].x = REACH + WALK_SPEED * WINDUP * 0.7;
    expect(botInput(s, 0, "hard").punch).toBe(false);
    s.bodies[1].vx = -WALK_SPEED;
    expect(botInput(s, 0, "easy").punch).toBe(false);
    expect(botInput(s, 0, "hard").punch).toBe(true);
  });

  it("sidesteps a visible wind-up with a delay, respecting hop cooldown", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const s = duel();
    s.bodies[1].swingAt = s.t;
    expect(botInput(s, 0, "hard").hop).toBe(false);
    s.t += WINDUP - 2;
    const dodge = botInput(s, 0, "hard");
    expect(dodge).toMatchObject({ x: expect.any(Number), punch: false, hop: true });
    expect(Math.abs(dodge.y)).toBeCloseTo(1);
    s.bodies[0].hopAt = s.t - 30;
    expect(botInput(s, 0, "hard").hop).toBe(false);
  });

  it("steers back inward even when the nearest rival is along the rim", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const s = duel();
    s.radius = 240;
    s.bodies[0].x = 230;
    Object.assign(s.bodies[1], { x: 200, y: -120 });
    const input = botInput(s, 0, "normal");
    expect(input.x).toBeLessThan(0);
    expect(Math.hypot(input.x, input.y)).toBeLessThanOrEqual(1);
  });
});
