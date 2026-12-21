import { describe, expect, it } from "vitest";
import { IDLE, punch, type Action, type Game } from "./def";
import { COUNTDOWN, DURATION, type Input } from "./model";
import { PUNCH_COOLDOWN } from "./sim";

const seat = (id: string) => ({ id, name: id, bot: false });
const lobby = () => punch.addPlayer(punch.addPlayer(punch.create(), seat("host")), seat("guest"));
const tick = (s: Game, steps = 1): Action => ({ type: "tick", token: s.token, steps, input: IDLE });
const move = (s: Game, input: Partial<Input>): Action => ({
  type: "input", token: s.token, input: { ...IDLE, ...input },
});

function advance(s: Game, steps: number) {
  for (let left = steps; left > 0; left -= 8) {
    s = punch.apply(s, "host", tick(s, Math.min(8, left)));
  }
  return s;
}

const start = () => punch.apply(lobby(), "host", { type: "start", skill: "hard" });
const fight = () => advance(start(), COUNTDOWN);

describe("Pepe Punch room", () => {
  it("reserves the clock and round controls for the host and validates network values", () => {
    const s = fight();
    expect(punch.hostOnly).toEqual(expect.arrayContaining(["start", "rematch", "tick"]));
    expect(() => punch.apply(lobby(), "guest", { type: "start" })).toThrow(/host/);
    expect(() => punch.apply(s, "guest", tick(s))).toThrow(/host/);
    expect(() => punch.apply(s, "stranger", move(s, {}))).toThrow();
    for (const n of [0, 1.5, 9, Infinity]) {
      expect(() => punch.apply(s, "host", tick(s, n))).toThrow();
    }
    for (const input of [{ x: NaN }, { y: Infinity }, { punch: "yes" }, { hop: 1 }]) {
      expect(() => punch.apply(s, "guest", move(s, input as Input))).toThrow();
    }
  });

  it("hides queued inputs and consumes even a quick tap once without changing past snapshots", () => {
    const s = fight();
    const press = move(s, { punch: true });
    const pressed = punch.apply(s, "guest", press);
    const released = punch.apply(pressed, "guest", move(pressed, {}));
    expect(punch.deferBroadcast!(s, pressed, press)).toBe(true);
    expect(punch.viewFor(released, "guest")).toEqual(punch.viewFor(s, "guest"));
    const before = structuredClone(released);
    const next = advance(released, PUNCH_COOLDOWN + 1);
    expect(next.battle!.bodies[1].swingAt).toBe(1);
    expect(released).toEqual(before);
  });

  it("caps oversized movement and releases a dropped direction after 20 ticks", () => {
    const s = fight();
    const guest = (state: Game) => state.battle!.bodies[1];
    const held = advance(punch.apply(s, "guest", move(s, { x: 1000 })), 20);
    const normal = advance(punch.apply(s, "guest", move(s, { x: 1 })), 20);
    expect(guest(held)).toEqual(guest(normal));
    expect(guest(held).x).toBeGreaterThan(guest(s).x);
    const released = punch.apply(normal, "guest", move(normal, {}));
    const coast = advance(held, 8);
    expect(guest(coast)).toEqual(guest(advance(released, 8)));
    expect(guest(coast).vx).toBeLessThan(guest(held).vx);
  });

  it("batches normal frames but immediately broadcasts a ring-out and credits one win", () => {
    const s = fight();
    const fourth = advance(s, 4);
    expect(punch.deferBroadcast!(s, fourth, tick(s, 4))).toBe(true);
    expect(punch.deferBroadcast!(fourth, advance(fourth, 1), tick(fourth))).toBe(false);
    Object.assign(s.battle!.bodies[1], { x: s.battle!.radius, y: 0, vx: 5 });
    const end = advance(s, 8);
    expect(end.phase).toBe("over");
    expect(end.battle!.t).toBe(1);
    expect(punch.deferBroadcast!(s, end, tick(s, 8))).toBe(false);
    expect(end.wins).toEqual([1, 0]);
    expect(advance(end, 8).wins).toEqual([1, 0]);
    const rematch: Action = { type: "rematch", token: end.token };
    expect(() => punch.apply(end, "guest", rematch)).toThrow(/host/);
    const replay = punch.apply(end, "host", rematch);
    expect(replay).toMatchObject({ phase: "fight", wins: [1, 0], skill: "hard" });
    expect(replay.battle).toEqual(start().battle);
    expect(punch.apply(replay, "guest", move(s, { y: 1 }))).toBe(replay);
    expect(punch.apply(replay, "host", tick(s))).toBe(replay);
  });

  it("does not award a win when multiple frogs survive the clock", () => {
    const s = fight();
    s.battle!.t = DURATION - 1;
    s.battle!.bodies.forEach((body, i) => Object.assign(body, { x: i ? 85 : -85, y: 0 }));
    const end = advance(s, 1);
    expect(end.phase).toBe("over");
    expect(end.battle!.winners).toEqual([0, 1]);
    expect(end.wins).toEqual([0, 0]);
  });
});
