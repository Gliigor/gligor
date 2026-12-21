import { describe, expect, it } from "vitest";
import { decodeResult, encodeResult, formatFinish, standings, totalOf, type RunResult } from "./race";

const run = (name: string, ms: number): RunResult => ({
  code: "AAAA", name, finishedAt: 1000,
  plan: ["angle", "wordle"],
  splits: [
    { id: "angle", ms, outcome: "solved", adj: -5000 },
    { id: "wordle", ms, outcome: "failed", adj: 45000 },
  ],
});

const shared = (r: RunResult) => decodeResult(encodeResult(r))!;

describe("Pepetle results", () => {
  it("agrees on a close winner from both sides of a shared race", () => {
    const a = run("A", 20051);
    const b = run("B", 20080);
    expect(shared(a)).toEqual(a);
    for (const board of [standings(a, [shared(b)]), standings(b, [shared(a)])]) {
      expect(board.map(({ r }) => r.name)).toEqual(["A", "B"]);
      expect(formatFinish(board[1].ms - board[0].ms)).toBe("0:00.058");
    }
  });

  it("gives exact ties shared places, including equal times after adjustments", () => {
    const a = run("A", 20000);
    const b = run("B", 22500);
    b.splits[0].adj = -10000;
    const c = run("C", 30000);
    expect(standings(b, [shared(c), shared(a)]).map(({ rank }) => rank)).toEqual([1, 1, 3]);
    expect(standings(c, [shared(b), shared(a)]).map(({ rank }) => rank)).toEqual([1, 1, 3]);
  });

  it("still reads v1 and v2 links in tenths and respects their original penalties", () => {
    const legacy = (v: number, s: string) => decodeResult(btoa(JSON.stringify({ v, n: "A", c: "AAAA", g: "angle.wordle", s, f: 1 })))!;
    expect(totalOf(legacy(1, "201s200f").splits)).toBe(100100);
    expect(totalOf(legacy(2, "201s-5,200f45").splits)).toBe(80100);
  });
});
