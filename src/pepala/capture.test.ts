import { describe, expect, it } from "vitest";
import { decodeCapture, encodeCapture, guessCapture } from "./capture";
import { Capture, EGG_OPTIONS, addPlayer, apply, newGame, viewFor } from "./engine";

const puzzle: Capture = {
  pits: [1, 0, 1, 0, 1, 0, 10, 2, 2, 8, 2, 4, 2, 15],
  seat: 0,
  from: 0,
  eggs: 5,
};

function table() {
  let s = newGame();
  for (const id of ["a", "b"]) s = addPlayer(s, { id, name: id, bot: false });
  return { ...apply(s, "a", { type: "start" }), seat: 0, pits: [...puzzle.pits] };
}

describe("Pepala capture records", () => {
  it("retains the biggest pre-move position through the final sweep for both players", () => {
    const initial = table();
    const first = apply(initial, "a", { type: "sow", pit: 0 });
    expect(first.bestCapture).toEqual(puzzle);
    const before = { ...first, seat: 0 };
    const second = apply(before, "a", { type: "sow", pit: 2 });
    expect(second.bestCapture).toEqual({ ...puzzle, pits: before.pits, from: 2, eggs: 9 });
    const end = apply({ ...second, seat: 0 }, "a", { type: "sow", pit: 4 });
    expect(end.phase).toBe("over");
    expect(end.anim?.sweep).toBe(true);
    expect(viewFor(end).bestCapture).toEqual(second.bestCapture);
    expect(apply(end, "b", { type: "rematch" }).bestCapture).toBeNull();
  });

  it("does not count an extra turn or swept eggs as a capture", () => {
    const s = { ...table(), pits: [0, 0, 0, 0, 0, 1, 16, 2, 2, 8, 2, 4, 2, 11] };
    expect(apply(s, "a", { type: "sow", pit: 5 }).bestCapture).toBeNull();
    expect(() => apply(s, "a", { type: "sow", pit: 2.5 })).toThrow();
  });
});

describe("Pepala puzzle links", () => {
  it.each(EGG_OPTIONS)("round-trips %i eggs per pit and either seat, recomputing the goal", eggs => {
    const pits = [...puzzle.pits];
    pits[13] += (eggs - 4) * 12;
    for (const seat of [0, 1]) {
      const actual = { ...puzzle, pits: seat ? [...pits.slice(7), ...pits.slice(0, 7)] : pits, seat, from: seat * 7 };
      const token = encodeCapture({ ...actual, eggs: 42 });
      expect(token).toMatch(/^[a-zA-Z0-9]+$/);
      expect(decodeCapture(token)).toEqual(actual);
      expect(guessCapture(actual, actual.from + 2)).toMatchObject({ caught: 9, success: true });
    }
  });

  it("accepts equal and better captures, rejects illegal guesses, and leaves the board intact", () => {
    const challenge = { ...puzzle, pits: [1, 0, 1, 0, 1, 0, 10, 4, 2, 8, 2, 4, 2, 13] };
    const token = encodeCapture(challenge);
    expect(guessCapture(challenge, 0)).toMatchObject({ caught: 5, success: true });
    expect(guessCapture(challenge, 4)).toMatchObject({ caught: 5, success: true });
    expect(guessCapture(challenge, 2)).toMatchObject({ caught: 9, success: true });
    expect(guessCapture(puzzle, 4)).toMatchObject({ caught: 3, success: false });
    for (const pit of [1, 0.1, 6, 7, -1, 14]) expect(guessCapture(puzzle, pit)).toBeNull();
    expect(encodeCapture(challenge)).toBe(token);
  });

  it("rejects malformed links, stores, empty pits, impossible totals, finished boards and non-captures", () => {
    const token = encodeCapture(puzzle);
    const invalid = [
      "", token.slice(1), token + "0", token.replace("v1", "v2"), token.slice(0, -1) + "!", token.repeat(1000),
      ...[1, 6, 7, 13, 14, 60].map(from => encodeCapture({ ...puzzle, from })),
      encodeCapture({ ...puzzle, pits: puzzle.pits.map((n, i) => i ? n : 60) }),
      encodeCapture({ ...puzzle, pits: [1, 0, 1, 0, 1, 0, 10, 0, 0, 0, 0, 0, 0, 35] }),
    ];
    for (const code of invalid) expect(decodeCapture(code)).toBeNull();
  });
});
