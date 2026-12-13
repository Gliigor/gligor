import { describe, expect, it } from "vitest";
import {
  CELLS,
  DIFF,
  EMPTY,
  MAX_GIVENS,
  MAX_MARKS,
  MIN_GIVENS,
  MIN_MARKS,
  MOON,
  SAME,
  SIZE,
  SUN,
  VALID_LINES,
  type Cell,
  countSolutions,
  cycle,
  findViolations,
  generatePuzzle,
  givenCount,
  hIndex,
  isSolved,
  markCount,
  solveLogically,
  vIndex,
} from "./logic";

const SEEDS = Array.from({ length: 200 }, (_, i) => `AAA${String.fromCharCode(65 + (i % 26))}:${i}:tango`);
const none = { h: Array(30).fill(0), v: Array(30).fill(0) };

describe("tango logic", () => {
  it("knows the 14 valid lines", () => {
    expect(VALID_LINES).toHaveLength(14);
    for (const line of VALID_LINES) {
      expect(line.filter((x) => x === SUN)).toHaveLength(3);
      expect(line.join("")).not.toMatch(/111|222/);
    }
  });

  it("makes the same puzzle for the same seed, and different ones for different seeds", () => {
    expect(generatePuzzle("ABCD:3:tango")).toEqual(generatePuzzle("ABCD:3:tango"));
    const boards = new Set(SEEDS.slice(0, 50).map((s) => generatePuzzle(s).solution.join("")));
    expect(boards.size).toBeGreaterThan(45);
  });

  it.each(SEEDS)("%s: valid solution, unique, solvable without guessing", (seed) => {
    const p = generatePuzzle(seed);
    expect(p.solution).toHaveLength(CELLS);
    for (let r = 0; r < SIZE; r++) {
      const row = p.solution.slice(r * SIZE, r * SIZE + SIZE).join("");
      const col = Array.from({ length: SIZE }, (_, k) => p.solution[k * SIZE + r]).join("");
      for (const line of [row, col]) {
        expect(line.split("1")).toHaveLength(4);
        expect(line).not.toMatch(/111|222/);
      }
    }
    p.givens.forEach((g, i) => g && expect(g).toBe(p.solution[i]));
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++) {
        const i = r * SIZE + c;
        if (c < SIZE - 1 && p.h[hIndex(r, c)]) expect(p.h[hIndex(r, c)]).toBe(p.solution[i] === p.solution[i + 1] ? SAME : DIFF);
        if (r < SIZE - 1 && p.v[vIndex(r, c)]) expect(p.v[vIndex(r, c)]).toBe(p.solution[i] === p.solution[i + SIZE] ? SAME : DIFF);
      }
    expect(givenCount(p)).toBeGreaterThanOrEqual(MIN_GIVENS);
    expect(givenCount(p)).toBeLessThanOrEqual(MAX_GIVENS);
    expect(markCount(p)).toBeGreaterThanOrEqual(MIN_MARKS);
    expect(markCount(p)).toBeLessThanOrEqual(MAX_MARKS);
    expect(countSolutions(p, 2)).toBe(1);
    expect(solveLogically(p)).toEqual(p.solution);
    expect(isSolved(p.solution, p)).toBe(true);
  });

  it("leaves real work: most cells start empty", () => {
    for (const seed of SEEDS.slice(0, 50)) expect(CELLS - givenCount(generatePuzzle(seed))).toBeGreaterThanOrEqual(CELLS - MAX_GIVENS);
  });

  it("flags three in a row", () => {
    const g = Array(CELLS).fill(EMPTY) as Cell[];
    g[0] = g[1] = g[2] = SUN;
    const v = findViolations(g, none);
    expect([...v.cells].sort()).toEqual([0, 1, 2]);
    expect(v.reasons).toContain("Three in a row");
    g[1] = MOON;
    expect(findViolations(g, none).cells.size).toBe(0);
    g[6] = g[12] = MOON;
    g[18] = MOON;
    expect([...findViolations(g, none).cells].sort((a, b) => a - b)).toEqual([6, 12, 18]);
  });

  it("flags more than three of a kind in a line", () => {
    const g = Array(CELLS).fill(EMPTY) as Cell[];
    [0, 1, 3, 4].forEach((i) => (g[i] = MOON));
    const v = findViolations(g, none);
    expect([...v.cells].sort((a, b) => a - b)).toEqual([0, 1, 3, 4]);
    expect(v.reasons[0]).toMatch(/More than 3 moons in a row/);
  });

  it("flags broken = and × markers only once both cells are filled", () => {
    const h = Array(30).fill(0);
    const v = Array(30).fill(0);
    h[hIndex(0, 0)] = SAME;
    v[vIndex(0, 0)] = DIFF;
    const g = Array(CELLS).fill(EMPTY) as Cell[];
    g[0] = SUN;
    expect(findViolations(g, { h, v }).cells.size).toBe(0);
    g[1] = MOON;
    g[6] = SUN;
    const out = findViolations(g, { h, v });
    expect([...out.h]).toEqual([hIndex(0, 0)]);
    expect([...out.v]).toEqual([vIndex(0, 0)]);
    expect([...out.cells].sort((a, b) => a - b)).toEqual([0, 1, 6]);
  });

  it("is not solved while incomplete or wrong", () => {
    const p = generatePuzzle("solved-check");
    const g = p.solution.slice();
    g[p.givens.indexOf(EMPTY)] = EMPTY;
    expect(isSolved(g, p)).toBe(false);
  });

  it("the solver refuses to guess", () => {
    expect(solveLogically({ givens: Array(CELLS).fill(EMPTY), ...none })).toBeNull();
    expect(countSolutions({ givens: Array(CELLS).fill(EMPTY), ...none }, 2)).toBe(2);
  });

  it("cycles empty -> sun -> moon -> empty", () => {
    expect([cycle(EMPTY), cycle(SUN), cycle(MOON)]).toEqual([SUN, MOON, EMPTY]);
  });
});
