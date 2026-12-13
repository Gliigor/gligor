import { describe, expect, it } from "vitest";
import { PUZZLES, SIZE, answerAt, cellNumber, cellsOf, clueAt, isSolved, pickPuzzle, scoreOf } from "./logic";

describe("mini crossword", () => {
  it("has only real 4×4 grids where rows and columns are the clued words", () => {
    for (const p of PUZZLES) {
      expect(p.rows).toHaveLength(SIZE);
      p.rows.forEach((r) => expect(r).toMatch(/^[A-Z]{4}$/));
      expect(p.clues).toHaveLength(8);
      for (const c of p.clues) {
        expect(cellsOf(c).map((i) => answerAt(p, i)).join("")).toBe(c.answer);
        expect(c.text.length).toBeGreaterThan(2);
      }
      expect(new Set(p.clues.map((c) => c.answer)).size).toBe(8);
    }
  });

  it("picks the same puzzle for the same seed", () => {
    expect(pickPuzzle("ABCD:0:crossword")).toBe(pickPuzzle("ABCD:0:crossword"));
  });

  it("numbers the grid like a newspaper mini", () => {
    expect([0, 1, 2, 3, 4, 8, 12, 5].map(cellNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, null]);
  });

  it("finds clues and checks a finished grid", () => {
    const p = PUZZLES[0];
    expect(clueAt(p, 5, "across").answer).toBe(p.rows[1]);
    expect(clueAt(p, 5, "down").answer).toBe(p.rows.map((r) => r[1]).join(""));
    expect(isSolved(p, p.rows.join("").split(""))).toBe(true);
    expect(isSolved(p, "X".repeat(16).split(""))).toBe(false);
  });

  it("gives a bonus only for a clean solve", () => {
    expect(scoreOf(0, 0)).toBe(-20);
    expect(scoreOf(1, 2)).toBe(46);
  });
});
