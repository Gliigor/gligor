import { describe, expect, it } from "vitest";
import { EMPTY, MARK, QUEEN, SIZE, type CellState, type PlayAction, conflicts, countSolutions, isSolved, logicSolve, makePuzzle, newPlay, nextState, play } from "./logic";

const seeds = Array.from({ length: 600 }, (_, i) => `${String.fromCharCode(65 + (i % 26))}Q${i}:${i % 9}:queens`);

const connected = (n: number, regions: number[], g: number) => {
  const cells = regions.flatMap((x, i) => (x === g ? [i] : []));
  const seen = new Set([cells[0]]);
  const stack = [cells[0]];
  while (stack.length) {
    const i = stack.pop()!;
    const r = Math.floor(i / n);
    const c = i % n;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr;
      const cc = c + dc;
      const j = rr * n + cc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n && regions[j] === g && !seen.has(j)) {
        seen.add(j);
        stack.push(j);
      }
    }
  }
  return seen.size === cells.length;
};

const solutionBoard = (n: number, solution: number[]): CellState[] => {
  const board: CellState[] = new Array(n * n).fill(EMPTY);
  solution.forEach((c, r) => (board[r * n + c] = QUEEN));
  return board;
};

describe("queens generator", () => {
  it("gives the same board for the same seed and different boards for different seeds", () => {
    expect(makePuzzle("ABCD:2:queens")).toEqual(makePuzzle("ABCD:2:queens"));
    const boards = new Set(seeds.slice(0, 50).map((s) => makePuzzle(s).regions.join("")));
    expect(boards.size).toBe(50);
  });

  it(
    "always builds a fair 7x7 board with exactly one solution",
    () => {
      for (const seed of seeds) {
        const { size: n, regions, solution } = makePuzzle(seed);
        expect(n).toBe(SIZE);
        expect(regions).toHaveLength(n * n);
        for (let g = 0; g < n; g++) {
          expect(regions.includes(g)).toBe(true);
          expect(connected(n, regions, g)).toBe(true);
        }
        expect(new Set(solution).size).toBe(n);
        expect(new Set(solution.map((c, r) => regions[r * n + c])).size).toBe(n);
        for (let r = 1; r < n; r++) expect(Math.abs(solution[r] - solution[r - 1])).toBeGreaterThan(1);
        expect(isSolved(n, regions, solutionBoard(n, solution))).toBe(true);
        expect(countSolutions(n, regions, 2)).toBe(1);
        const logic = logicSolve(n, regions);
        expect(logic.solved).toBe(true);
        expect(logic.level).toBeGreaterThanOrEqual(2);
        expect(logic.level).toBeLessThanOrEqual(3);
      }
    },
    60_000,
  );

  it("works for 6x6 too", () => {
    for (const seed of seeds.slice(0, 100)) {
      const p = makePuzzle(seed, 6);
      expect(countSolutions(6, p.regions, 2)).toBe(1);
      expect(logicSolve(6, p.regions).solved).toBe(true);
    }
  });
});

describe("queens board rules", () => {
  const n = 4;
  const regions = [0, 0, 1, 1, 0, 2, 2, 1, 3, 3, 2, 1, 3, 3, 2, 2];

  it("cycles empty -> X -> queen -> empty", () => {
    expect(nextState(EMPTY)).toBe(MARK);
    expect(nextState(MARK)).toBe(QUEEN);
    expect(nextState(QUEEN)).toBe(EMPTY);
  });

  it("flags queens sharing a row, column or region, and touching queens", () => {
    const board = (cells: number[]): CellState[] => Array.from({ length: n * n }, (_, i) => (cells.includes(i) ? QUEEN : i === 3 ? MARK : EMPTY));
    expect([...conflicts(n, regions, board([0, 3]))].sort()).toEqual([0, 3]);
    expect([...conflicts(n, regions, board([1, 13]))].sort((a, b) => a - b)).toEqual([1, 13]);
    expect([...conflicts(n, regions, board([0, 4]))].sort((a, b) => a - b)).toEqual([0, 4]);
    expect([...conflicts(n, regions, board([5, 10]))].sort((a, b) => a - b)).toEqual([5, 10]);
    expect(conflicts(n, regions, board([1, 8])).size).toBe(0);
    expect(conflicts(n, regions, board([0, 7])).size).toBe(0);
  });

  it("only counts a full, clash-free board as solved", () => {
    const { size, regions: regs, solution } = makePuzzle("WXYZ:0:queens");
    const board = solutionBoard(size, solution);
    expect(isSolved(size, regs, board)).toBe(true);
    const partial = board.slice();
    partial[solution[0]] = MARK;
    expect(isSolved(size, regs, partial)).toBe(false);
  });
});

describe("queens play reducer", () => {
  const p = makePuzzle("PLAY:1:queens");
  const n = p.size;
  const run = (actions: PlayAction[]) => actions.reduce((s, a) => play(p, s, a), newPlay(n));

  it("applies fast key presses in order", () => {
    const s = run([{ type: "toggle", to: QUEEN }, { type: "erase" }, { type: "toggle", to: QUEEN }, { type: "move", dr: 0, dc: 1 }, { type: "move", dr: 0, dc: 1 }, { type: "cycle" }]);
    expect(s.board[0]).toBe(QUEEN);
    expect(s.cursor).toBe(2);
    expect(s.board[2]).toBe(MARK);
    expect(run([{ type: "move", dr: -1, dc: -1 }]).cursor).toBe(0);
  });

  it("makes one drag a single undo step", () => {
    let s = run([{ type: "cycle", i: 5 }]);
    s = play(p, s, { type: "paint", cells: [0, 1], to: MARK, begin: true });
    s = play(p, s, { type: "paint", cells: [2], to: MARK, begin: false });
    s = play(p, s, { type: "paint", cells: [3], to: MARK, begin: false });
    expect(s.board.slice(0, 6)).toEqual([MARK, MARK, MARK, MARK, EMPTY, MARK]);
    s = play(p, s, { type: "undo" });
    expect(s.board.slice(0, 6)).toEqual([EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, MARK]);
    s = play(p, s, { type: "undo" });
    expect(s.board.every((x) => x === EMPTY)).toBe(true);
  });

  it("drags only paint over matching cells, never over queens", () => {
    let s = run([{ type: "toggle", to: QUEEN }]);
    s = play(p, s, { type: "paint", cells: [0, 1], to: MARK, begin: true });
    expect(s.board.slice(0, 2)).toEqual([QUEEN, MARK]);
  });

  it("wins on the solution and then ignores edits", () => {
    const actions: PlayAction[] = p.solution.flatMap((c, r) => [{ type: "cycle", i: r * n + c } as PlayAction, { type: "cycle", i: r * n + c } as PlayAction]);
    const s = run(actions);
    expect(s.won).toBe(true);
    expect(play(p, s, { type: "clear" })).toBe(s);
  });
});
