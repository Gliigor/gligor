import { describe, expect, it } from "vitest";
import { GameState, MERCY, addPlayer, newGame, viewFor } from "./engine";
import { frogReaction } from "./frogReaction";

function table(): GameState {
  let state = newGame();
  for (const id of ["A", "B", "C", "D"]) state = addPlayer(state, { id, name: id, bot: false });
  return { ...state, mode: "nomercy", phase: "playing", turn: "B" };
}

describe("Pepo frogs", () => {
  it("reacts to one card and reserves the danger warning for No Mercy", () => {
    const s = table();
    const p = s.players[0];
    expect(frogReaction(s, { ...p, count: 1 })).toBe("smug");
    expect(frogReaction(s, { ...p, count: MERCY - 6 })).toBe("calm");
    expect(frogReaction(s, { ...p, count: MERCY - 5 })).toBe("sweat");
    expect(frogReaction({ ...s, mode: "extreme" }, { ...p, count: 24 })).toBe("calm");
  });

  it("distinguishes a +10 from a smaller stack adding up to ten", () => {
    const s = table();
    s.stack = { total: 10, min: 10 };
    expect(frogReaction(s, s.players[0])).toBe("calm");
    expect(frogReaction(s, s.players[1])).toBe("pop");
    s.stack = { total: 10, min: 6 };
    expect(frogReaction(s, s.players[0])).toBe("laugh");
    expect(frogReaction(s, s.players[1])).toBe("panic");
  });

  it("identifies the counter after a Swirl reverses direction and skips an eliminated seat", () => {
    const s = table();
    s.stack = { total: 6, min: 4 };
    s.dir = -1;
    s.players[2].out = true;
    const guest = viewFor(s, "A");
    expect(guest.players.map((p) => frogReaction(guest, p))).toEqual(["calm", "panic", "out", "laugh"]);
  });

  it("celebrates the round winner and keeps the other knocked-out frogs down", () => {
    const s = table();
    s.phase = "roundEnd";
    s.roundWinner = "A";
    expect(frogReaction(s, { ...s.players[0], count: 1 })).toBe("dance");
    expect(frogReaction(s, { ...s.players[1], out: true })).toBe("out");
    expect(frogReaction(s, { ...s.players[2], count: 1 })).toBe("calm");
  });
});
