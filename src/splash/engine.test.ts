import { describe, expect, it, vi } from "vitest";
import * as bots from "./bot";
import { splash } from "./def";
import { addPlayer, apply, newGame, removePlayer, safeMove, toMove, viewFor } from "./engine";
import { CAP, JUMPS, MAX_PLAYERS, TURN_MS, type GameState, type Power } from "./types";

const seat = (i: number, bot = false) => ({ id: String(i), name: `Frog ${i}`, bot });

function lobby(n: number, humans = n) {
  let s = newGame();
  for (let i = 0; i < n; i++) s = addPlayer(s, seat(i, i >= humans));
  return s;
}

const start = (n: number, humans = n) => apply(lobby(n, humans), "0", { type: "start" }, 1000);
const next = (s: GameState) => apply(s, "0", { type: "next", token: s.token });
const claim = (s: GameState, id: string, pad: number) => apply(s, id, { type: "claim", token: s.token, pad });
const lock = (s: GameState, id: string, pad: number, power: Power | null = null) =>
  apply(s, id, { type: "lock", token: s.token, pad, power });

describe("Pepe Splash table", () => {
  it("limits seats and opens one more pad than players, with at least one five", () => {
    expect(() => start(1)).toThrow(/two players/);
    expect(() => lobby(MAX_PLAYERS + 1)).toThrow(/full/);
    expect(removePlayer(lobby(2), "1").players).toHaveLength(1);
    for (let count = 2; count <= MAX_PLAYERS; count++) {
      const s = start(count);
      expect(s.pads).toHaveLength(count + 1);
      expect(s.pads.every((pad) => pad >= 2 && pad <= 5)).toBe(true);
      expect(s.pads).toContain(5);
      expect(() => addPlayer(s, seat(99))).toThrow();
      expect(() => removePlayer(s, "0")).toThrow();
      expect(addPlayer(s, seat(1))).toBe(s);
    }
  });

  it("hides picks and power spending but shares calls, readiness and chat", () => {
    let s = splash.create();
    for (let i = 0; i < 3; i++) s = splash.addPlayer(s, seat(i));
    s = splash.apply(s, "0", { type: "start" });
    const token = s.token;
    s = splash.apply(s, "0", { type: "claim", pad: 0, token });
    s = splash.apply(s, "0", { type: "lock", pad: 1, power: "pounce", token });
    s = splash.apply(s, "1", { type: "chat", text: "Splash!" });
    expect(splash.viewFor(s, "0").players[0].pick).toEqual({ pad: 1, power: "pounce" });
    const rival = splash.viewFor(s, "2");
    expect(rival.social.chat[0].text).toBe("Splash!");
    expect(rival.players[0]).toMatchObject({ claim: 0, ready: true, pick: null, powers: ["double", "pounce"] });
    expect(rival.history).toEqual([]);
    expect(splash.toMove(rival)).toBe("2");
    expect(splash.toMove(splash.viewFor(s, "0"))).toBeNull();
    expect(splash.preservesTurn!({ type: "claim", pad: 1, token })).toBe(true);
  });

  it("rejects duplicate calls, locked edits, invalid pads, unknown powers and stale actions", () => {
    const s = claim(start(2), "0", 0);
    expect(() => claim(s, "0", 1)).toThrow(/One call/);
    for (const pad of [-1, 0.5, 3, NaN]) {
      expect(() => claim(s, "1", pad)).toThrow(/pad/);
      expect(() => lock(s, "1", pad)).toThrow(/pad/);
    }
    expect(() => lock(s, "1", 0, "triple" as Power)).toThrow(/power/);
    expect(() => lock(s, "unknown", 1)).toThrow(/players/);
    expect(() => next(s)).toThrow();
    const committed = lock(s, "1", 1);
    expect(() => lock(committed, "1", 0)).toThrow(/locked/);
    expect(() => claim(committed, "1", 1)).toThrow(/locked/);
    const fresh = next(lock(committed, "0", 0));
    expect(fresh.players.every((p) => !p.ready && p.pick === null && p.claim === null)).toBe(true);
    expect(() => apply(fresh, "0", { type: "lock", token: s.token, pad: 1, power: null })).toThrow(/over/);
    expect(() => apply(fresh, "0", { type: "timeout", token: s.token })).toThrow(/over/);
  });
});

describe("splash scoring", () => {
  it("awards solo doubles before call and dragonfly bonuses, with no bonus for bluffing", () => {
    const s = { ...start(2), pads: [5, 4, 2], golden: 0 };
    const called = claim(claim(s, "0", 0), "1", 0);
    const result = lock(lock(called, "1", 1), "0", 0, "double");
    expect(result.phase).toBe("reveal");
    expect(result.players.map((p) => p.score)).toEqual([15, 4]);
    expect(result.pads).toEqual([5, 4, 2]);
    expect(result.history[0].landings[0]).toMatchObject({ outcome: "solo", gain: 15 });
    expect(viewFor(result, "1").players[0].pick).toEqual({ pad: 0, power: "double" });
    const fresh = next(result);
    expect(fresh.pads).toEqual([1, 1, 3]);
    expect(fresh.history[0].pads).toEqual([5, 4, 2]);
    expect(() => lock(fresh, "0", 1, "double")).toThrow(/power/);
  });

  it("lets one pouncer take a contested pad, spends losing powers and pays a lone pouncer normally", () => {
    const s = { ...start(4), pads: [5, 3, 4, 7, 8], golden: 0 };
    let result = lock(claim(s, "2", 0), "0", 0, "double");
    result = lock(lock(lock(result, "3", 1, "pounce"), "1", 0), "2", 0, "pounce");
    expect(result.players.map((p) => p.score)).toEqual([0, 0, 10, 3]);
    expect(result.history[0].landings.map((l) => l.outcome)).toEqual(["splash", "splash", "steal", "solo"]);
    expect(result.players[0].powers).toEqual(["pounce"]);
    expect(result.players[2].powers).toEqual(["double"]);
    expect(next(result).pads).toEqual([1, 1, 5, CAP, CAP]);
  });

  it("grows contested pads by two, capped at eight, even when multiple pounces cancel", () => {
    const s = { ...start(4), pads: [5, 7, 8, 2, 3], golden: 0 };
    let result = lock(lock(s, "0", 0, "pounce"), "1", 0, "pounce");
    result = lock(lock(result, "2", 1), "3", 1);
    expect(result.players.map((p) => p.score)).toEqual([0, 0, 0, 0]);
    expect(next(result).pads).toEqual([7, CAP, CAP, 3, 4]);
    expect(() => lock(next(result), "1", 0, "pounce")).toThrow(/power/);
  });

  it("plays seven jumps, includes every dragonfly, shares ties and rejects replay across rematches", () => {
    let s = start(2);
    const first = s.token;
    for (let jump = 1; jump <= JUMPS; jump++) {
      expect(s.jump).toBe(jump);
      if ([3, 5, 7].includes(jump)) {
        expect(s.golden).toBeGreaterThanOrEqual(0);
        expect(s.golden).toBeLessThan(s.pads.length);
      } else expect(s.golden).toBeNull();
      s = lock(lock(s, "0", 0, jump === 1 ? "double" : null), "1", 0);
      expect(s.history).toHaveLength(jump);
      expect(toMove(s)).toBeNull();
      if (jump < JUMPS) s = next(s);
    }
    expect(s.phase).toBe("over");
    expect(s.winners).toEqual(["0", "1"]);
    const rematch = apply(s, "0", { type: "rematch", token: s.token });
    expect(rematch.history).toEqual([]);
    expect(rematch.players[0].powers).toEqual(["double", "pounce"]);
    expect(rematch.token).toBeGreaterThan(s.token);
    expect(() => apply(rematch, "0", { type: "claim", token: first, pad: 0 })).toThrow(/over/);
  });
});

describe("clock and automatic jumps", () => {
  it("keeps one bot thinking, hides choices and waits indefinitely for a solo player", () => {
    let s = start(MAX_PLAYERS, 1);
    for (let jump = 1; jump <= JUMPS; jump++) {
      const v = viewFor(s, "0");
      expect(v.remainingMs).toBeNull();
      expect(toMove(s)).toBe("0");
      expect(v.players.slice(1).every((p) => p.pick === null)).toBe(true);
      expect(v.players.slice(1).filter((p) => !p.ready)).toHaveLength(1);
      const before = s.players.slice(1);
      expect(v.players.map((p) => p.claim)).toEqual(s.players.map((p) => p.claim));
      expect(() => apply(s, "0", { type: "timeout", token: s.token })).toThrow(/timer/);
      s = lock(claim(s, "0", 1), "0", 0);
      expect(s.history[jump - 1].landings).toHaveLength(MAX_PLAYERS);
      expect(s.players.slice(1).map((p) => p.claim)).toEqual(before.map((p) => p.claim));
      for (const p of before.filter((p) => p.ready)) {
        expect(s.players.find((seat) => seat.id === p.id)!.pick).toEqual(p.pick);
      }
      if (jump < JUMPS) s = next(s);
    }
    expect(s.winners.length).toBeGreaterThan(0);
  });

  it("gives the thinking bot only public calls, including on a timeout", () => {
    const spy = vi.spyOn(bots, "reactToCalls");
    try {
      const s = lock(claim(start(4, 2), "0", 0), "0", 1, "double");
      spy.mockClear();
      const result = apply(s, "1", { type: "timeout", token: s.token }, 26_000);
      expect(spy).toHaveBeenCalledTimes(1);
      const [publicBoard, thinkingId] = spy.mock.calls[0];
      expect(publicBoard.players.every((p) => !p.ready && p.pick === null)).toBe(true);
      expect(publicBoard.players[0].claim).toBe(0);
      expect(publicBoard.players[0].powers).toEqual(["double", "pounce"]);
      expect(result.players.find((p) => p.id === thinkingId)!.ready).toBe(true);
      expect(result.history[0].landings).toHaveLength(4);
      expect(result.phase).toBe("reveal");
    } finally {
      spy.mockRestore();
    }
  });

  it("retains locked choices and settles all remaining seats with no automatic power spending", () => {
    expect(splash.hostOnly).toEqual(expect.arrayContaining(["start", "next", "timeout", "rematch"]));
    expect(splash.turnLimit!.ms).toBe(TURN_MS);
    const s = lock(claim(start(3), "1", 2), "0", 1, "double");
    expect(viewFor(s, "1", 6000).remainingMs).toBe(20_000);
    expect(viewFor(s, "1", 99_000).remainingMs).toBe(0);
    s.players[2].online = false;
    expect(toMove(s)).toBe("2");
    expect(safeMove(s, "1")).toEqual({ type: "lock", pad: 2, power: null, token: s.token });
    const result = apply(s, "2", { type: "timeout", token: s.token }, 26_000);
    expect(result.phase).toBe("reveal");
    expect(result.players[0].pick).toEqual({ pad: 1, power: "double" });
    expect(result.players[1].pick).toEqual({ pad: 2, power: null });
    expect(result.players[2].pick!.power).toBeNull();
    expect(viewFor(result, "1").remainingMs).toBeNull();
    expect(() => apply(result, "1", { type: "next", token: s.token })).toThrow(/host/);
  });
});
