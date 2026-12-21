import { describe, expect, it } from "vitest";
import { addPlayer, apply, MERCY, newGame, viewFor, type GameState } from "./engine";
import { SECTOR_ANGLE, wheelFor } from "./wheel";

function chaseSun(): GameState {
  let s = newGame();
  for (const id of ["Alice", "Bob"]) s = addPlayer(s, { id, name: id, bot: false });
  return apply({
    ...s, phase: "playing", mode: "nomercy", turn: "Bob",
    roulette: { victim: "Bob", color: null, flipped: 0 },
    discard: [{ id: 1, color: null, kind: "roulette" }],
    draw: [
      { id: 2, color: "sun", kind: 8 },
      { id: 3, color: null, kind: "wild6" },
      { id: 4, color: "lotus", kind: 7 },
    ],
  }, "Bob", { type: "roulette", color: "sun" });
}

function landing(s: GameState, me: string) {
  const wheel = wheelFor(viewFor(s, me), me);
  return wheel.slices[-wheel.angle / SECTOR_ANGLE];
}

describe("Pepe Roulette", () => {
  it("keeps every colour on the public wheel and uses one neutral sector for all private misses", () => {
    const s = chaseSun();
    const miss = apply(s, "Bob", { type: "draw" });
    const wild = apply(miss, "Bob", { type: "draw" });
    const publicWheel = (game: GameState) => wheelFor(viewFor(game, "Alice"), "Alice");
    const first = publicWheel(s);
    expect(first.target).toBe("sun");
    expect(first.slices).toEqual(expect.arrayContaining(["lily", "lotus", "sun", "dusk", "miss"]));
    expect(first.slices).not.toContain("wild");
    expect(publicWheel(miss).slices).toEqual(first.slices);
    expect(publicWheel(miss).angle).toBe(publicWheel(wild).angle);
    expect(publicWheel(wild).result).toBe("miss");
  });

  it("lands on each actual draw, including wilds, and keeps the final hit after the turn advances", () => {
    let s = chaseSun();
    for (const [i, colour] of ["lotus", "wild", "sun"].entries()) {
      s = apply(s, "Bob", { type: "draw" });
      expect(s.took).toEqual({
        by: "Bob", n: 1, seq: i + 1,
        roulette: { target: "sun", flipped: i + 1, hit: colour === "sun" },
      });
      expect(landing(s, "Bob")).toBe(colour);
      expect(landing(s, "Alice")).toBe(colour === "sun" ? "sun" : "miss");
      expect(viewFor(s, "Alice").players[1].hand).toEqual([]);
    }
    expect(JSON.stringify(viewFor(s, "Alice").log)).not.toContain("Sun 8");
    expect(s.roulette).toBeNull();
    expect(s.turn).toBe("Alice");
    expect(s.players[1].hand).toHaveLength(3);
  });

  it("does not replay an old result for a new target or invent a spin for an empty deck", () => {
    const s = apply(chaseSun(), "Bob", { type: "draw" });
    const fresh = { ...chaseSun(), took: s.took, draw: [] };
    expect(wheelFor(fresh, "Bob").seq).toBeUndefined();
    const ended = apply(fresh, "Bob", { type: "draw" });
    expect(ended.roulette).toBeNull();
    expect(wheelFor(ended, "Bob").seq).toBeUndefined();
  });

  it("shows a neutral miss if the Mercy rule has already reclaimed the hand", () => {
    const s = chaseSun();
    s.players[1].hand = Array.from({ length: MERCY - 1 }, (_, i) => ({ id: i + 5, color: "lily", kind: 1 }));
    const ended = apply(s, "Bob", { type: "draw" });
    expect(ended.players[1].out).toBe(true);
    expect(landing(ended, "Bob")).toBe("miss");
    expect(landing(ended, "Alice")).toBe("miss");
  });
});
