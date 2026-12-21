import { afterEach, describe, expect, it, vi } from "vitest";
import { CATCH_PAUSE_MS, pepo } from "./def";
import { dumpToOne, type Card, type Mode } from "./engine";

function table(kind: Card["kind"] = 3, mode: Mode = "classic") {
  let s = pepo.create();
  for (const id of ["A", "B", "C"]) s = pepo.addPlayer(s, { id, name: id, bot: id === "B" });
  const lily = (id: number): Card => ({ id, kind: 2, color: "lily" });
  const first: Card = { id: 0, kind, color: kind === "roulette" ? null : "lily" };
  return {
    ...s, phase: "playing" as const, mode, turn: "A", discard: [lily(10)], draw: [lily(11), lily(12)],
    players: s.players.map((p, i) => ({
      ...p, hand: i ? [lily(i * 2), lily(i * 2 + 1)] : [first, lily(1)], count: 2,
    })),
  };
}

const playFirst = (s: ReturnType<typeof pepo.create> = table()) => pepo.apply(s, "A", { type: "play", id: 0 });

describe("PEPO catch pause at the table", () => {
  afterEach(() => { vi.useRealTimers(); });

  it.each(["classic", "extreme", "nomercy"] as const)("holds the turn for a human catch in %s", (mode) => {
    vi.useFakeTimers({ now: 1000 });
    const s = playFirst(table(3, mode));
    expect(pepo.turnLimit!.since(s)).toBe(1000);
    expect(pepo.turnLimit!.ms).toBe(4000);
    expect(pepo.hostOnly).toContain("resume");
    expect(pepo.botDelay(s)).toBeGreaterThan(CATCH_PAUSE_MS);
    expect(() => pepo.apply(s, "B", { type: "play", id: 2 })).toThrow(/moment/);
    expect(() => pepo.apply(s, "B", { type: "draw" })).toThrow(/moment/);
    vi.advanceTimersByTime(3500);
    const chat = pepo.apply(s, "C", { type: "chat", text: "Hey" });
    const view = pepo.viewFor(chat, "C");
    expect(view.catchRemainingMs).toBe(500);
    expect(view.catchStartedAt).toBeUndefined();
    expect(view.players[0].hand).toEqual([]);
    const caught = pepo.apply(chat, "C", { type: "catch", who: "A" });
    expect(caught.players[0].count).toBe(3);
    expect(caught.turn).toBe("B");
    expect(pepo.turnLimit!.since(caught)).toBeNull();
    expect(() => pepo.apply(caught, "B", { type: "catch", who: "A" })).toThrow(/Too late/);
  });

  it("resumes after a late call and does not pause for a pre-call", () => {
    const before = playFirst(pepo.apply(table(), "A", { type: "pepo" }));
    const after = pepo.apply(playFirst(), "A", { type: "pepo" });
    for (const s of [before, after]) {
      expect(pepo.turnLimit!.since(s)).toBeNull();
      expect(s.players[0].called).toBe(true);
      expect(s.exposed).toBeNull();
      expect(pepo.apply(s, "B", { type: "play", id: 2 }).turn).toBe("C");
    }
  });

  it("preserves the original deadline on someone else's call and resumes without consuming the turn", () => {
    vi.useFakeTimers({ now: 1200 });
    const s = playFirst(table("roulette", "nomercy"));
    const pick = { type: "roulette", color: "sun" } as const;
    expect(() => pepo.apply(s, "B", pick)).toThrow(/moment/);
    vi.advanceTimersByTime(2500);
    const called = pepo.apply(s, "C", { type: "pepo" });
    expect(pepo.turnLimit!.since(called)).toBe(1200);
    vi.advanceTimersByTime(1500);
    const next = pepo.apply(called, "B", pepo.turnLimit!.timeout(called, "B"));
    expect(pepo.turnLimit!.since(next)).toBeNull();
    expect(next.exposed).toBe("A");
    expect(next.turn).toBe("B");
    const picked = pepo.apply(next, "B", pick);
    expect(picked.exposed).toBeNull();
    expect(picked.roulette?.color).toBe("sun");
  });

  it("holds a repeat turn after a skip and skips the pause for a hand swap that leaves two cards", () => {
    const hop = playFirst(table("hopall", "nomercy"));
    expect(hop.turn).toBe("A");
    expect(() => pepo.apply(hop, "A", { type: "play", id: 1 })).toThrow(/moment/);
    const swap = pepo.apply(table(7, "nomercy"), "A", { type: "play", id: 0, target: "C" });
    expect(pepo.turnLimit!.since(swap)).toBeNull();
  });
});

describe("No Mercy Dump All calls", () => {
  function setup() {
    const s = table("dump", "nomercy");
    const me = s.players[0];
    me.hand.push({ kind: 9, color: "lily", id: 80 }, { kind: 6, color: "dusk", id: 81 });
    me.count = me.hand.length;
    return s;
  }
  const action = { type: "play", id: 0, dumpCall: true } as const;

  it("lets a guest dump three cards and call before any opponent can catch them", () => {
    const s = setup();
    const view = pepo.viewFor(s, "A");
    expect(dumpToOne(view, view.players[0].hand)?.id).toBe(0);
    const next = pepo.apply(s, "A", action);
    const other = pepo.viewFor(next, "B");
    expect(other.players[0]).toMatchObject({ count: 1, called: true, hand: [] });
    expect(other.transfer).toMatchObject({ kind: "dump", count: 3 });
    expect(other.log[other.log.length - 1].text).toContain("PEPO!");
    expect(other.turn).toBe("B");
    expect(other.catchRemainingMs).toBeUndefined();
    expect(other.exposed).toBeNull();
    expect(() => pepo.apply(next, "B", { type: "catch", who: "A" })).toThrow(/Too late/);
  });

  it("still allows a plain dump and the normal catch window", () => {
    const next = playFirst(setup());
    expect(next.exposed).toBe("A");
    expect(next.catchStartedAt).toBeDefined();
    expect(pepo.apply(next, "C", { type: "catch", who: "A" }).players[0].count).toBe(3);
  });

  it("validates the hand, card and turn on the host", () => {
    const s = setup();
    const hand = s.players[0].hand;
    expect(() => pepo.apply(s, "A", { ...action, id: 1 })).toThrow(/Dump All/);
    expect(() => pepo.apply(s, "B", action)).toThrow(/turn/);
    expect(dumpToOne({ ...s, stack: { min: 2, total: 2 } }, hand)).toBeUndefined();
    expect(dumpToOne({ ...s, drew: true }, hand)).toBeUndefined();
    expect(() => pepo.apply({ ...s, drew: true }, "A", action)).toThrow(/just found/);
    expect(() => pepo.apply(table("dump", "nomercy"), "A", action)).toThrow(/exactly one/);
    hand[1].color = "sun";
    expect(dumpToOne(s, hand)).toBeUndefined();
    expect(() => pepo.apply(s, "A", action)).toThrow(/exactly one/);
  });
});
