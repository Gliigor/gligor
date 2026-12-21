import { describe, it, expect, vi } from "vitest";
import { addPlayer, apply, GameState, newGame, oneDieLeft, viewFor } from "./engine";

function chase(): GameState {
  let game = newGame();
  for (const id of ["a", "b"]) game = addPlayer(game, { id, name: id, bot: false });
  const start = apply(game, "a", { type: "start" });
  return { ...start, rolls: 1, dice: [6, 6, 1, 6, 6], held: [true, true, false, true, true] };
}

describe("one die to go", () => {
  it("shows the real loose die and the same result on a guest refresh without another roll", () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0.25);
    try {
      const rolled = apply(chase(), "a", { type: "roll" });
      const nextHold = apply(rolled, "a", { type: "hold", i: 1 });
      expect(oneDieLeft(rolled)).toEqual({ loose: 2, hit: false, face: 6, result: "Miss · needed 6, rolled 2" });
      expect(oneDieLeft(viewFor(nextHold))).toEqual(oneDieLeft(rolled));
      expect(random).toHaveBeenCalledTimes(1);
    } finally {
      random.mockRestore();
    }
  });

  it("distinguishes first PEPE, bonus and scratched joker", () => {
    const s = apply(chase(), "a", { type: "roll" });
    s.dice[2] = 6;
    expect(oneDieLeft(s).result).toContain("50 available");
    s.players[0].card.pepe = 50;
    expect(oneDieLeft(s).result).toContain("+100");
    s.players[0].card.pepe = 0;
    expect(oneDieLeft(s).result).toContain("joker");
  });

  it("ignores the opening throw, mixed holds, and multiple loose dice", () => {
    const s = chase();
    expect(oneDieLeft(s)).toBeNull();
    expect(oneDieLeft(apply({ ...s, dice: [5, 6, 2, 6, 6] }, "a", { type: "roll" }))).toBeNull();
    expect(oneDieLeft(apply({ ...s, held: [true, true, false, false, true] }, "a", { type: "roll" }))).toBeNull();
  });
});
