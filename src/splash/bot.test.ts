import { afterEach, describe, expect, it, vi } from "vitest";
import { botName, planBot, reactToCalls } from "./bot";
import { addPlayer, newGame } from "./engine";
import { JUMPS, MAX_PLAYERS, type GameState } from "./types";

function pond(): GameState {
  const s = addPlayer(newGame(), { id: "a", name: "Blue", bot: true });
  const table = addPlayer(s, { id: "b", name: "Rival", bot: false });
  table.players[0].powers = [];
  return { ...table, phase: "picking", jump: 1, pads: [5, 5, 5] };
}

describe("Splash bots", () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it("gives a full room distinct names even when a human took one", () => {
    const names = ["pip"];
    while (names.length < MAX_PLAYERS) names.push(botName(names));
    expect(new Set(names.map(name => name.toLowerCase())).size).toBe(MAX_PLAYERS);
  });

  it("can call honestly, bluff another pad, or stay silent", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.35);
    const s = pond();
    const honest = planBot(s, "a");
    expect(honest.claim).toBe(honest.pad);
    s.players[0].name = "Plum";
    const bluff = planBot(s, "a");
    expect(bluff.claim).not.toBeNull();
    expect(bluff.claim).not.toBe(bluff.pad);
    random.mockReturnValue(0.9);
    expect(planBot(s, "a").claim).toBeNull();
  });

  it("uses public calls to avoid a collision or steal, without inspecting private moves", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.25);
    const s = pond();
    for (const key of ["pick", "ready"]) {
      Object.defineProperty(s.players[1], key, { get() { throw new Error("Hidden move"); } });
    }
    expect(reactToCalls(s, "a")).toEqual({ pad: 0, power: null });
    s.players[1].claim = 0;
    expect(reactToCalls(s, "a")).toEqual({ pad: 1, power: null });
    s.players[0].powers = ["pounce"];
    expect(reactToCalls(s, "a")).toEqual({ pad: 0, power: "pounce" });
  });

  it("accounts for the leader's recent favourite when spending its last Double", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.2);
    const s = pond();
    s.jump = JUMPS;
    s.players[0].powers = ["double"];
    s.history = [4, 5, 6].map(jump => ({
      jump, pads: s.pads, golden: null,
      landings: [{ id: "b", pad: 0, power: null, claim: null, gain: 5, outcome: "solo" }],
    }));
    s.players[0].score = 3;
    expect(reactToCalls(s, "a")).toEqual({ pad: 0, power: "double" });
    s.players[1].score = 4;
    expect(reactToCalls(s, "a")).toEqual({ pad: 1, power: "double" });
  });
});
