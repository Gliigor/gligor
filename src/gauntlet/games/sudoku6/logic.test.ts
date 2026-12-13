import { describe, expect, it } from "vitest";
import {
  CELLS,
  GIVENS,
  boxOf,
  countSolutions,
  findConflicts,
  generatePuzzle,
  isSolved,
  nextEmpty,
  solveBySingles,
} from "./logic";

const seeds = Array.from({ length: 150 }, (_, i) => `AAAB:${i}:sudoku6`);

describe("sudoku6 logic", () => {
  it("gives the same puzzle for the same seed and different ones for different seeds", () => {
    expect(generatePuzzle("AAAA:0:sudoku6")).toEqual(generatePuzzle("AAAA:0:sudoku6"));
    const distinct = new Set(seeds.slice(0, 40).map((s) => generatePuzzle(s).puzzle.join("")));
    expect(distinct.size).toBeGreaterThan(35);
  });

  it("boxes are 2 rows x 3 columns", () => {
    expect(boxOf(0)).toBe(0);
    expect(boxOf(2)).toBe(0);
    expect(boxOf(3)).toBe(1);
    expect(boxOf(6)).toBe(0);
    expect(boxOf(12)).toBe(2);
    expect(boxOf(35)).toBe(5);
  });

  it("every seed makes a valid solution with the target number of givens", () => {
    for (const s of seeds) {
      const { puzzle, solution } = generatePuzzle(s);
      expect(puzzle).toHaveLength(CELLS);
      expect(isSolved(solution)).toBe(true);
      expect(puzzle.filter(Boolean)).toHaveLength(GIVENS);
      puzzle.forEach((d, i) => d && expect(d).toBe(solution[i]));
    }
  });

  it("every seed has exactly one solution, equal to the stored one", () => {
    for (const s of seeds) {
      const { puzzle, solution } = generatePuzzle(s);
      expect(countSolutions(puzzle, 3)).toBe(1);
      expect(solveBySingles(puzzle)).toEqual(solution);
    }
  });

  it("detects conflicts and solved grids", () => {
    const { puzzle, solution } = generatePuzzle("conflicts");
    expect(findConflicts(puzzle).size).toBe(0);
    const g = puzzle.slice();
    const empty = g.indexOf(0);
    g[empty] = solution[empty];
    expect(findConflicts(g).size).toBe(0);
    const wrong = puzzle.slice();
    const a = puzzle.findIndex((d) => d > 0);
    const peerEmpty = puzzle.findIndex((d, i) => d === 0 && i !== a && Math.floor(i / 6) === Math.floor(a / 6));
    if (peerEmpty >= 0) {
      wrong[peerEmpty] = puzzle[a];
      const bad = findConflicts(wrong);
      expect(bad.has(a)).toBe(true);
      expect(bad.has(peerEmpty)).toBe(true);
    }
    expect(isSolved(puzzle)).toBe(false);
    expect(isSolved(solution)).toBe(true);
  });

  it("nextEmpty wraps and returns -1 when full", () => {
    const { puzzle, solution } = generatePuzzle("next");
    const e = puzzle.indexOf(0);
    expect(nextEmpty(puzzle, e)).not.toBe(e);
    expect(puzzle[nextEmpty(puzzle, 35)]).toBe(0);
    expect(nextEmpty(solution, 0)).toBe(-1);
  });
});
