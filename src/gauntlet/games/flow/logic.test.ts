import { describe, expect, it } from "vitest";
import { CELLS, adjacent, isSolved, linked, makePuzzle, scoreOf } from "./logic";

describe("vine links", () => {
  it("builds solvable, deterministic puzzles", () => {
    for (let i = 0; i < 150; i++) {
      const p = makePuzzle(`seed-${i}`);
      expect(makePuzzle(`seed-${i}`)).toEqual(p);
      expect(p.pairs.length).toBeGreaterThanOrEqual(5);
      expect(p.pairs.length).toBeLessThanOrEqual(8);
      expect(isSolved(p, p.solution)).toBe(true);
      const dots = p.pairs.flat();
      expect(new Set(dots).size).toBe(dots.length);
      p.solution.forEach((v) => expect(v.length).toBeGreaterThanOrEqual(3));
      expect(p.solution.flat().length).toBe(CELLS);
    }
  });

  it("rejects gaps, crossings and broken vines", () => {
    const p = makePuzzle("check");
    const missing = p.solution.map((v, k) => (k === 0 ? v.slice(0, -1) : v));
    expect(isSolved(p, missing)).toBe(false);
    const reversed = p.solution.map((v) => v.slice().reverse());
    expect(isSolved(p, reversed)).toBe(true);
    const jump = [p.pairs[0][0], p.pairs[0][1]];
    expect(linked(p, 0, jump)).toBe(adjacent(jump[0], jump[1]));
  });

  it("gives the bonus only without hints", () => {
    expect(scoreOf(0)).toBe(-10);
    expect(scoreOf(2)).toBe(60);
  });
});
