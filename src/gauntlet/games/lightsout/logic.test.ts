import { expect, it } from "vitest";
import { cells, makeBoard, toggle } from "./logic";

it("flips only the pressed cell and its orthogonal neighbors", () => {
  expect(toggle(0, 2)).toBe(0b000100110);
  expect(toggle(0, 4)).toBe(0b010111010);
  for (const i of cells) expect(toggle(toggle(341, i), i)).toBe(341);
});

it("produces reproducible boards exactly three to five moves from dark", () => {
  const distance = new Map([[0, 0]]);
  for (const [board, depth] of distance) {
    for (const i of cells) {
      const next = toggle(board, i);
      if (!distance.has(next)) distance.set(next, depth + 1);
    }
  }
  const boards = new Set<number>();
  for (let i = 0; i < 1000; i++) {
    const seed = `race:${i}`;
    const board = makeBoard(seed);
    expect(makeBoard(seed)).toBe(board);
    expect([3, 4, 5]).toContain(distance.get(board));
    boards.add(board);
  }
  expect(boards.size).toBeGreaterThan(100);
});
