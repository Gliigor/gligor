import { describe, expect, it } from "vitest";
import { addPlayer, apply, Card, GameState, newGame, viewFor } from "./engine";

function table(kind: Card["kind"], rest: Card[] = [{ id: 1, color: "sun", kind: 4 }]) {
  const hands: Card[][] = [
    [{ id: 0, color: "lily", kind }, ...rest],
    [{ id: 2, color: "dusk", kind: 6 }],
    [{ id: 3, color: "lily", kind: 9 }],
  ];
  let s = newGame();
  for (const id of ["a", "b", "c"]) s = addPlayer(s, { id, name: id, bot: false });
  const game: GameState = {
    ...s, phase: "playing", mode: "nomercy", turn: "a", dir: -1,
    players: s.players.map((p, i) => ({ ...p, hand: hands[i], count: hands[i].length })),
  };
  return apply(game, "a", { type: "play", id: 0, target: "c" });
}

describe("No Mercy hand transfers", () => {
  it("sends a swap to spectators without leaking the cards", () => {
    const result = table(7);
    const other = viewFor(result, "b");
    expect(other.transfer).toEqual({ seq: 1, kind: "swap", by: "a", target: "c" });
    expect(other.players.map((p) => p.hand.length)).toEqual([0, 1, 0]);
    expect(viewFor(result, "a").players[0].hand[0].id).toBe(3);
  });

  it("signals a 0 in the current direction and clears on an ordinary play", () => {
    const result = table(0);
    expect(result.transfer).toEqual({ seq: 1, kind: "pass", by: "a" });
    expect(result.players.map((p) => p.hand[0].id)).toEqual([2, 3, 1]);
    expect(apply({ ...result, color: "sun" }, "c", { type: "play", id: 1 }).transfer).toBeUndefined();
  });

  it.each([0, 7])("never animates a winning %i as a transfer", (kind) => {
    const result = table(kind, []);
    expect(result.roundWinner).toBe("a");
    expect(result.transfer).toBeUndefined();
  });

  it("counts the Dump All card in a winning combo and resets on the next deal", () => {
    const result = table("dump", [{ id: 4, color: "lily", kind: 4 }, { id: 5, color: "lily", kind: 6 }]);
    expect(viewFor(result, "b").transfer).toEqual({ seq: 1, kind: "dump", by: "a", count: 3 });
    expect(result.roundWinner).toBe("a");
    expect(apply(result, "a", { type: "next" }).transfer).toBeUndefined();
  });
});
