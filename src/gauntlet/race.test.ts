import { describe, expect, it } from "vitest";
import { decodeResult, encodeResult, formatFinish, rivalKey, standings, updateRivals, totalOf, type RunResult } from "./race";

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

describe("rival identity", () => {
  it("keeps both Players, replacing a live score only for the same participant", () => {
    const a = run("Player", 23400);
    const b = run("Player", 25700);
    const rivals = updateRivals(updateRivals([], a, "one"), b, "two");
    expect(rivals.map(rivalKey)).toEqual(["live:one", "live:two"]);
    const replay = updateRivals(rivals, { ...a, name: "Renamed" }, "one");
    expect(replay.map((r) => r.name)).toEqual(["Renamed", "Player"]);
    expect(updateRivals(rivals, a, "two")).toHaveLength(2);
  });

  it("recognises repeated and live links without exporting participant IDs", () => {
    const a = { ...run("Player", 23400), resultId: "run-1" };
    const b = { ...a, resultId: "run-2" };
    const links = updateRivals(updateRivals([], shared(a)), shared(b));
    expect(links).toHaveLength(2);
    const live = updateRivals(links, shared(a), "one");
    expect(live.map(rivalKey)).toEqual(["live:one", "link:run-2"]);
    expect(updateRivals(live, shared(a))).toEqual(live);
    expect(shared(live[0])).toEqual(a);
  });

  it("still deduplicates old links by their contents", () => {
    const a = shared(run("Player", 23400));
    const list = updateRivals([a], shared(run("Player", 25700)));
    expect(updateRivals(list, a)).toHaveLength(2);
  });
});
