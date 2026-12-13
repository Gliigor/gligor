import { expect, it } from "vitest";
import { generatePuzzle, rotate, trace } from "./logic";

it("constructs reproducible, fully connected routes with a substantial playable scramble", () => {
  const layouts = new Set<string>();
  for (let k = 0; k < 512; k++) {
    const seed = `AAAA:${k}:pipes`;
    const p = generatePuzzle(seed);
    expect(generatePuzzle(seed)).toEqual(p);
    expect(trace(p.solution, p.source).size).toBe(25);
    expect(trace(p.board, p.source).size).toBeLessThan(25);
    expect(p.board.filter((m, i) => m !== p.solution[i]).length).toBeGreaterThanOrEqual(16);
    for (const [i, mask] of p.board.entries()) {
      expect([mask, rotate(mask), rotate(rotate(mask)), rotate(rotate(rotate(mask)))]).toContain(p.solution[i]);
      if (i === p.source || i === p.destination) expect(mask).toBe(p.solution[i]);
    }
    layouts.add(p.solution.join(","));
  }
  expect(layouts.size).toBeGreaterThan(420);
});

it("requires reciprocal connections and never wraps across rows", () => {
  expect([...trace([2, 2], 0)]).toEqual([0]);
  expect([...trace([0, 0, 0, 0, 2, 8], 4)]).toEqual([4]);
});
