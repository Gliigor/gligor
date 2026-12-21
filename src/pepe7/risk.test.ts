import { describe, expect, it } from "vitest";
import { GameState, addPlayer, apply, fullDeck, newGame, nextCardRisk, viewFor } from "./engine";

function table(chance: boolean): GameState {
  let s = newGame();
  for (const id of ["a", "b"]) s = addPlayer(s, { id, name: id, bot: false });
  const draw = fullDeck();
  draw.splice(draw.indexOf(12), 1);
  if (chance) draw.splice(draw.indexOf("chance"), 1);
  const players = [{ ...s.players[0], nums: [12], chance }, s.players[1]];
  return { ...s, phase: "playing", turn: "a", players, draw, deckLeft: draw.length };
}

describe("Pepe 7 next-card risk", () => {
  it("shows the chance of spending protection instead of busting, including on guests", () => {
    const s = viewFor(table(true));
    expect(s.draw).toEqual([]);
    expect(nextCardRisk(s, s.players[0])).toEqual({ bust: 0, spendChance: 11 / s.deckLeft });
  });

  it("returns to normal bust odds immediately after Second Chance is used", () => {
    const s = table(true);
    s.draw.push(...s.draw.splice(s.draw.indexOf(12), 1));
    const next = apply(s, "a", { type: "hit" });
    expect(next.players[0]).toMatchObject({ status: "in", chance: false });
    expect(nextCardRisk(next, next.players[0])).toEqual({ bust: 10 / next.deckLeft, spendChance: 0 });
  });

  it("counts the reshuffle when there are no cards left in the deck", () => {
    const s: GameState = { ...table(true), draw: [], deckLeft: 0, discard: [12, 12, "freeze", 4] };
    expect(nextCardRisk(s, s.players[0])).toEqual({ bust: 0, spendChance: 0.5 });
    expect(nextCardRisk(s, s.players[1])).toEqual({ bust: 0, spendChance: 0 });
  });
});
