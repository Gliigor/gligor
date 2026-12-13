import { describe, expect, it } from "vitest";
import {
  CELLS,
  CROSS,
  FILL,
  MOTIFS,
  SIZE,
  arrangements,
  cluesOf,
  countSolutions,
  generatePuzzle,
  isSolved,
  lineMatches,
  lineSolve,
  motifGrid,
  progressOf,
  puzzleFrom,
  type Mark,
} from "./logic";

const seeds = Array.from({ length: 300 }, (_, i) => `${String.fromCharCode(65 + (i % 26))}${i}:${i % 9}:nonogram`);

describe("nonogram logic", () => {
  it("reads clues as run lengths", () => {
    expect(cluesOf([true, true, false, true, false, false])).toEqual([2, 1]);
    expect(cluesOf([false, false])).toEqual([]);
    expect(cluesOf(new Array(10).fill(true))).toEqual([10]);
  });

  it("enumerates every layout of a line", () => {
    expect(arrangements([10])).toHaveLength(1);
    expect(arrangements([])).toHaveLength(1);
    expect(arrangements([1])).toHaveLength(10);
    expect(arrangements([3, 2], 7)).toHaveLength(3);
    for (const a of arrangements([2, 1, 3])) expect(cluesOf(a)).toEqual([2, 1, 3]);
  });

  it("has well-formed 10x10 motifs with unique names", () => {
    expect(MOTIFS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(MOTIFS.map((m) => m.name)).size).toBe(MOTIFS.length);
    for (const m of MOTIFS) {
      expect(m.rows).toHaveLength(SIZE);
      for (const r of m.rows) expect(r).toMatch(/^[#.]{10}$/);
      const filled = motifGrid(m).filter(Boolean).length;
      expect(filled).toBeGreaterThan(30);
      expect(filled).toBeLessThan(70);
    }
  });

  it("every motif, plain and mirrored, is line-solvable and has exactly one solution", () => {
    for (const m of MOTIFS) {
      for (const mirror of [false, true]) {
        const p = puzzleFrom(motifGrid(m, mirror));
        const s = lineSolve(p.rowClues, p.colClues);
        expect(s.solved, `${m.name}${mirror ? " (mirrored)" : ""} needs a guess`).toBe(true);
        expect(s.grid.map((v) => v === 1)).toEqual(p.solution);
        expect(countSolutions(p.rowClues, p.colClues)).toBe(1);
      }
    }
  });

  it("generates the same puzzle for the same seed", () => {
    expect(generatePuzzle("ABCD:3:nonogram")).toEqual(generatePuzzle("ABCD:3:nonogram"));
  });

  it("generates a line-solvable puzzle for many seeds and uses the whole motif set", () => {
    const names = new Set<string>();
    for (const seed of seeds) {
      const p = generatePuzzle(seed);
      names.add(p.name);
      expect(p.solution).toHaveLength(CELLS);
      expect(p.rowClues).toHaveLength(SIZE);
      expect(p.colClues).toHaveLength(SIZE);
      const s = lineSolve(p.rowClues, p.colClues);
      expect(s.solved).toBe(true);
      expect(s.grid.map((v) => v === 1)).toEqual(p.solution);
      for (const c of [...p.rowClues, ...p.colClues]) expect(c.length).toBeLessThanOrEqual(5);
    }
    expect(names.size).toBe(MOTIFS.length);
  });

  it("detects a line solver dead end and an ambiguous puzzle", () => {
    const ambiguous = puzzleFrom(Array.from({ length: CELLS }, (_, i) => i === 0 || i === 11));
    expect(lineSolve(ambiguous.rowClues, ambiguous.colClues).solved).toBe(false);
    expect(countSolutions(ambiguous.rowClues, ambiguous.colClues)).toBe(2);
  });

  it("checks the win on fills only, ignoring X marks", () => {
    const p = generatePuzzle("win-check");
    const marks: Mark[] = p.solution.map((f) => (f ? FILL : CROSS));
    expect(isSolved(marks, p)).toBe(true);
    expect(progressOf(marks, p)).toBe(1);
    const blanks: Mark[] = p.solution.map((f) => (f ? FILL : 0));
    expect(isSolved(blanks, p)).toBe(true);
    const wrong = blanks.slice();
    wrong[p.solution.indexOf(false)] = FILL;
    expect(isSolved(wrong, p)).toBe(false);
    expect(progressOf(wrong, p)).toBeLessThan(1);
    const missing = blanks.slice();
    missing[p.solution.indexOf(true)] = CROSS;
    expect(isSolved(missing, p)).toBe(false);
  });

  it("marks a line as matching once its fills fit the clue", () => {
    const p = generatePuzzle("line-match");
    const marks: Mark[] = new Array(CELLS).fill(0);
    expect(lineMatches(marks, "row", 0, p.rowClues[0])).toBe(p.rowClues[0].length === 0);
    for (let c = 0; c < SIZE; c++) if (p.solution[c]) marks[c] = FILL;
    expect(lineMatches(marks, "row", 0, p.rowClues[0])).toBe(true);
  });
});
