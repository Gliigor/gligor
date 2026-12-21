import { afterEach, describe, expect, it, vi } from "vitest";
import { addPlayer, apply, cannonShot, newGame, viewFor, type Card, type GameState } from "./engine";

function table(first: Card["kind"] = "splash"): GameState {
  const game = ["alice", "bob", "cleo", "dino"].reduce(
    (s, id) => addPlayer(s, { id, name: id, bot: false }), newGame(),
  );
  const lily = (id: number): Card => ({ id, color: "lily", kind: 3 });
  return {
    ...game, phase: "playing", turn: "alice", discard: [lily(1)],
    draw: Array.from({ length: 30 }, (_, i) => lily(i + 20)), deckLeft: 30,
    players: game.players.map((p, i) => ({
      ...p, count: 2, hand: [i ? lily(i + 3) : { id: 2, color: first === "wild4" ? null : "lily", kind: first }, lily(i + 10)],
    })),
  };
}

describe("Extreme cannon", () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it("keeps the original shot probabilities", () => {
    expect(Array.from({ length: 100 }, (_, i) => cannonShot(() => (i + .5) / 100)).reduce((totals, n) => {
      totals[n]++;
      return totals;
    }, Array(7).fill(0))).toEqual([42, 22, 14, 10, 7, 3, 2]);
  });

  it("shares one result per opponent for Splash, including misses and no card identities", () => {
    vi.spyOn(Math, "random").mockReturnValueOnce(.1).mockReturnValueOnce(.5).mockReturnValueOnce(.999).mockReturnValue(.8);
    const next = apply(table(), "alice", { type: "play", id: 2 });
    const guest = viewFor(next, "bob");
    expect(guest.shot).toEqual({ by: "dino", n: 6, seq: 3, targets: [
      { by: "bob", n: 0 }, { by: "cleo", n: 1 }, { by: "dino", n: 6 },
    ] });
    expect(guest.players.map((p) => p.count)).toEqual([1, 2, 3, 8]);
    expect(guest.players[3].hand).toEqual([]);
    expect(apply(next, "bob", { type: "draw" }).shot?.targets).toEqual([{ by: "bob", n: 3 }]);
  });

  it("keeps both Pepe +4 shots separate and awards their sum", () => {
    vi.spyOn(Math, "random").mockReturnValueOnce(.7).mockReturnValueOnce(.9);
    const next = apply(table("wild4"), "alice", { type: "play", id: 2, color: "lily" });
    expect(next.shot).toEqual({ by: "bob", n: 6, seq: 1, targets: [{ by: "bob", n: 2 }, { by: "bob", n: 4 }] });
    expect(next.players[1].count).toBe(8);
  });
});
