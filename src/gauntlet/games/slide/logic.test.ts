import { describe, expect, it } from "vitest";
import { GOAL, makePuzzle, move } from "./logic";

describe("slide", () => {
  it("only swaps the blank with an orthogonal neighbour", () => {
    expect(move(GOAL, 7)).toBe("123456708");
    expect(move(move(GOAL, 5), 8)).toBe(GOAL);
    for (const i of [-1, 0, 6, 8, 9]) expect(move(GOAL, i)).toBe(GOAL);
    expect(move("120453786", 3)).toBe("120453786");
  });

  it("produces varied, deterministic boards with independently verified optimal distances", () => {
    const distances = new Map([[GOAL, 0]]);
    const queue = [GOAL];
    for (let i = 0; i < queue.length; i++) {
      const board = queue[i], distance = distances.get(board)!;
      if (distance === 18) break;
      const gap = board.indexOf("0");
      for (const step of [-3, -1, 1, 3]) {
        const pos = gap + step;
        if (pos < 0 || pos > 8 || (Math.abs(step) === 1 && (pos / 3 | 0) !== (gap / 3 | 0))) continue;
        const tiles = board.split("");
        [tiles[gap], tiles[pos]] = [tiles[pos], tiles[gap]];
        const next = tiles.join("");
        if (!distances.has(next)) {
          distances.set(next, distance + 1);
          queue.push(next);
        }
      }
    }
    const boards = new Set<string>();
    const depths = new Set<number>();
    for (let n = 0; n < 500; n++) {
      const seed = `WAVE:${n}:slide`;
      const puzzle = makePuzzle(seed);
      expect(makePuzzle(seed)).toEqual(puzzle);
      expect(distances.get(puzzle.board)).toBe(puzzle.depth);
      expect(puzzle.depth).toBeGreaterThanOrEqual(12);
      expect(puzzle.depth).toBeLessThanOrEqual(18);
      boards.add(puzzle.board);
      depths.add(puzzle.depth);
    }
    expect(boards.size).toBeGreaterThan(450);
    expect(depths.size).toBe(7);
  });
});
