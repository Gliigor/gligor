import { it, expect } from "vitest";
import { duelPlan, duelScore, publicPick, validScores } from "./duel";
import { roundSeed } from "./plan";
import type { Split } from "./race";

const solved = (ms: number, adj = 0): Split => ({ id: "angle", outcome: "solved", ms, adj });
const miss: Split = { id: "angle", outcome: "failed", ms: 300, adj: 0 };
const skip: Split = { ...miss, outcome: "skipped" };

it("uses both picks in order, a different surprise and seeds tied to the invitation", () => {
  const ids = ["wordle", "angle", "queens", "flow"];
  const first = duelPlan("a", "angle", "flow", ids);
  expect(first.slice(0, 2)).toEqual(["angle", "flow"]);
  expect(new Set(first).size).toBe(3);
  expect(duelPlan("a", "angle", "flow", ids.reverse())).toEqual(first);
  expect(roundSeed("a", 1, "flow")).not.toBe(roundSeed("b", 1, "flow"));
});

it("awards solves before misses, then uses the faster adjusted time without rounding", () => {
  const a = [solved(10000, -5000), solved(90000)];
  const b = [solved(5001), miss];
  expect(duelScore(a, b)).toEqual({ you: 2, friend: 0, over: true, rounds: [1, 1] });
  expect(duelScore(b, a).friend).toBe(2);
});

it("waits for both scores, uses the decider on a tie and draws on double misses", () => {
  const a = [solved(10000), miss];
  const b = [solved(10000), skip];
  expect(duelScore(a, b.slice(0, 1)).rounds).toEqual([0]);
  expect(duelScore(a, b)).toEqual({ you: 0, friend: 0, over: false, rounds: [0, 0] });
  expect(duelScore([...a, solved(8000)], [...b, solved(9500)])).toMatchObject({ over: true, you: 1 });
  expect(duelScore([...a, miss], [...b, miss])).toMatchObject({ over: true, you: 0, friend: 0 });
});

it("only shares score data and rejects scores for the wrong puzzle", () => {
  const published = publicPick({ name: "Player", host: true, rival: [], pick: "angle", splits: [{ ...miss, detail: "solution" }] });
  expect(published.splits).toEqual([miss]);
  expect(validScores(published.splits, ["angle"])).toBe(true);
  expect(validScores(published.splits, ["flow"])).toBe(false);
  expect(validScores([solved(-1)], ["angle"])).toBe(false);
});
