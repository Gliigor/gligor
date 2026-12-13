import { createRng } from "../../kit";

export const SIZE = 10;
export const CELLS = SIZE * SIZE;

/** What the player has put in a cell. */
export type Mark = 0 | 1 | 2;
export const EMPTY: Mark = 0;
export const FILL: Mark = 1;
export const CROSS: Mark = 2;

export type Tint = "good" | "accent" | "bad" | "water" | "warn" | "text";

export interface Motif {
  name: string;
  tint: Tint;
  rows: string[];
}

export interface Puzzle {
  name: string;
  tint: Tint;
  solution: boolean[];
  rowClues: number[][];
  colClues: number[][];
}

/** Hand-drawn 10x10 forest pictures. Every one is tested to be line-solvable (unique, no guessing), mirrored too. */
export const MOTIFS: Motif[] = [
  {
    name: "Pine tree",
    tint: "good",
    rows: [
      "....##....",
      "...####...",
      "..######..",
      "...####...",
      "..######..",
      ".########.",
      "..######..",
      ".########.",
      "##########",
      "....##....",
    ],
  },
  {
    name: "Oak tree",
    tint: "good",
    rows: [
      "...####...",
      ".########.",
      "##########",
      "##########",
      ".########.",
      "..######..",
      "....##....",
      "....##....",
      "...####...",
      "..######..",
    ],
  },
  {
    name: "Toadstool",
    tint: "bad",
    rows: [
      "...####...",
      ".###..###.",
      "##########",
      "#..####..#",
      "##########",
      "...#..#...",
      "...#..#...",
      "...#..#...",
      "..##..##..",
      "..######..",
    ],
  },
  {
    name: "Acorn",
    tint: "warn",
    rows: [
      "....#.....",
      "....##....",
      ".########.",
      "##########",
      ".########.",
      ".##.#####.",
      ".#.######.",
      "..######..",
      "...####...",
      "....##....",
    ],
  },
  {
    name: "Leaf",
    tint: "good",
    rows: [
      "........##",
      "......####",
      "....######",
      "...###.###",
      "..###.####",
      ".###.#####",
      ".##.#####.",
      ".#.#####..",
      "..####....",
      ".#........",
    ],
  },
  {
    name: "Pinecone",
    tint: "warn",
    rows: [
      "....##....",
      "...####...",
      "..#.##.#..",
      "..######..",
      ".##.##.##.",
      ".########.",
      ".##.##.##.",
      "..######..",
      "..#.##.#..",
      "...####...",
    ],
  },
  {
    name: "Owl",
    tint: "accent",
    rows: [
      ".#......#.",
      ".##....##.",
      ".########.",
      "#..####..#",
      "#.#.##.#.#",
      "#..#..#..#",
      ".###..###.",
      ".###..###.",
      "..######..",
      "..#.##.#..",
    ],
  },
  {
    name: "Fox",
    tint: "warn",
    rows: [
      "#........#",
      "##......##",
      "###....###",
      "##########",
      "#..####..#",
      "##.####.##",
      "##########",
      ".###..###.",
      "..######..",
      "....##....",
    ],
  },
  {
    name: "Rabbit",
    tint: "text",
    rows: [
      ".##.......",
      ".##.......",
      "..##......",
      "..####....",
      ".######...",
      ".##.###...",
      ".#######..",
      "..########",
      "..#######.",
      ".##..##.##",
    ],
  },
  {
    name: "Squirrel",
    tint: "warn",
    rows: [
      ".###......",
      "#####.....",
      "######....",
      "#.####..#.",
      "...###.###",
      "..#######.",
      ".########.",
      ".#######..",
      "..######..",
      ".##.##....",
    ],
  },
  {
    name: "Hedgehog",
    tint: "warn",
    rows: [
      "..........",
      "...#.#.#..",
      "..#######.",
      ".#########",
      "##########",
      "#.########",
      ".#########",
      "..########",
      "...#...#..",
      "..........",
    ],
  },
  {
    name: "Deer",
    tint: "warn",
    rows: [
      "#.#....#.#",
      "###....###",
      "..#....#..",
      "..##..##..",
      "...####...",
      ".########.",
      "..#.##.#..",
      "...####...",
      "...####...",
      "....##....",
    ],
  },
  {
    name: "Frog",
    tint: "good",
    rows: [
      ".##....##.",
      "#..#..#..#",
      "#.##..##.#",
      ".########.",
      "##########",
      "#........#",
      ".##....##.",
      "..######..",
      ".##.##.##.",
      "##..##..##",
    ],
  },
  {
    name: "Snail",
    tint: "good",
    rows: [
      "..........",
      "...####...",
      "..#....#..",
      ".#.###..#.",
      ".#.#.#..#.",
      ".#.#..#.#.",
      "#..####.#.",
      ".#.....#..",
      ".########.",
      "##########",
    ],
  },
  {
    name: "Bird",
    tint: "water",
    rows: [
      "...###....",
      "..#####...",
      ".##.###...",
      "#######...",
      "..#####..#",
      "..#######.",
      "..#######.",
      "...#####..",
      "....#.#...",
      "...##.##..",
    ],
  },
  {
    name: "Fish",
    tint: "water",
    rows: [
      "..........",
      "....###...",
      "...#####..",
      "#.#######.",
      "####.#####",
      "##########",
      "#.#######.",
      "...#####..",
      "....###...",
      "..........",
    ],
  },
  {
    name: "Butterfly",
    tint: "accent",
    rows: [
      "###.##.###",
      "####..####",
      ".###..###.",
      "..##..##..",
      "..######..",
      ".###..###.",
      "####..####",
      "###....###",
      "##......##",
      "..........",
    ],
  },
  {
    name: "Bee",
    tint: "accent",
    rows: [
      "..##..##..",
      ".#..##..#.",
      ".#..##..#.",
      "..######..",
      ".#########",
      "##..#..#.#",
      "##..#..#.#",
      ".#########",
      "..######..",
      "...#..#...",
    ],
  },
  {
    name: "Bear paw",
    tint: "text",
    rows: [
      ".##....##.",
      ".##.##.##.",
      "....##....",
      ".##....##.",
      ".##.##.##.",
      "...####...",
      "..######..",
      ".########.",
      ".########.",
      "..##..##..",
    ],
  },
  {
    name: "Cabin",
    tint: "warn",
    rows: [
      "....##....",
      "...####...",
      "..######..",
      ".########.",
      "##########",
      ".#......#.",
      ".#.##.#.#.",
      ".#.##...#.",
      ".#.##...#.",
      "##########",
    ],
  },
  {
    name: "Tent",
    tint: "accent",
    rows: [
      "....##....",
      "....##....",
      "...####...",
      "...#..#...",
      "..##..##..",
      "..#....#..",
      ".##....##.",
      ".#..##..#.",
      "##.####.##",
      "##########",
    ],
  },
  {
    name: "Campfire",
    tint: "bad",
    rows: [
      ".....#....",
      "....##....",
      "...###.#..",
      "..######..",
      "..##.###..",
      "..#...##..",
      "...#..#...",
      "##.####.##",
      ".###..###.",
      "##......##",
    ],
  },
  {
    name: "Moon",
    tint: "accent",
    rows: [
      "...####...",
      ".####.....",
      ".###......",
      "###.......",
      "###.......",
      "###.......",
      "###.....#.",
      ".###...###",
      ".######.#.",
      "...####...",
    ],
  },
  {
    name: "Rain cloud",
    tint: "water",
    rows: [
      "..........",
      "...####...",
      "..######..",
      ".########.",
      "##########",
      ".########.",
      "..........",
      ".#..#..#..",
      ".#..#..#..",
      "....#.....",
    ],
  },
  {
    name: "Mountain lake",
    tint: "water",
    rows: [
      "....##....",
      "...####...",
      "..##.###..",
      ".####.###.",
      "##########",
      "..........",
      ".########.",
      "##########",
      ".########.",
      "..........",
    ],
  },
];

export const rowOf = (i: number) => Math.floor(i / SIZE);
export const colOf = (i: number) => i % SIZE;

export const lineIndices = (axis: "row" | "col", k: number) =>
  Array.from({ length: SIZE }, (_, j) => (axis === "row" ? k * SIZE + j : j * SIZE + k));

/** Run lengths of filled cells, e.g. ##.#.. -> [2, 1]; an empty line has no clues. */
export function cluesOf(line: boolean[]): number[] {
  const out: number[] = [];
  let run = 0;
  for (const f of line) {
    if (f) run++;
    else if (run) {
      out.push(run);
      run = 0;
    }
  }
  if (run) out.push(run);
  return out;
}

export function motifGrid(m: Motif, mirror = false): boolean[] {
  const grid: boolean[] = [];
  for (const row of m.rows) {
    const cells = row.split("").map((ch) => ch === "#");
    grid.push(...(mirror ? cells.reverse() : cells));
  }
  return grid;
}

export function puzzleFrom(solution: boolean[], name = "", tint: Tint = "good"): Puzzle {
  const rowClues = Array.from({ length: SIZE }, (_, r) => cluesOf(lineIndices("row", r).map((i) => solution[i])));
  const colClues = Array.from({ length: SIZE }, (_, c) => cluesOf(lineIndices("col", c).map((i) => solution[i])));
  return { name, tint, solution, rowClues, colClues };
}

/** Every way to lay out the clues in a line of length n, as filled/empty arrays. */
export function arrangements(clues: number[], n = SIZE): boolean[][] {
  const out: boolean[][] = [];
  const line = new Array<boolean>(n).fill(false);
  const place = (k: number, from: number) => {
    if (k === clues.length) {
      out.push(line.slice());
      return;
    }
    const len = clues[k];
    const rest = clues.slice(k + 1).reduce((s, x) => s + x + 1, 0);
    for (let start = from; start + len + rest <= n; start++) {
      for (let j = start; j < start + len; j++) line[j] = true;
      place(k + 1, start + len + 1);
      for (let j = start; j < start + len; j++) line[j] = false;
    }
  };
  place(0, 0);
  return out;
}

export interface SolveResult {
  /** true when pure line logic decided every cell (so the solution is unique and needs no guessing). */
  solved: boolean;
  /** 1 = filled, 0 = empty, -1 = undecided. */
  grid: number[];
  /** How many full sweeps over all 20 lines it took: a rough difficulty measure. */
  sweeps: number;
}

/**
 * Line solver: for each row and column, keep only the layouts that agree with
 * what is already known and mark cells that are the same in all of them.
 * Repeats until nothing changes. This is exactly the reasoning a human does
 * one line at a time, so solved === true means the puzzle never needs a guess.
 */
export function lineSolve(rowClues: number[][], colClues: number[][]): SolveResult {
  const grid = new Array<number>(CELLS).fill(-1);
  const lines = [
    ...rowClues.map((c, k) => ({ idx: lineIndices("row", k), options: arrangements(c) })),
    ...colClues.map((c, k) => ({ idx: lineIndices("col", k), options: arrangements(c) })),
  ];
  let sweeps = 0;
  let changed = true;
  while (changed) {
    changed = false;
    sweeps++;
    for (const line of lines) {
      line.options = line.options.filter((opt) => opt.every((f, j) => grid[line.idx[j]] === -1 || grid[line.idx[j]] === (f ? 1 : 0)));
      if (!line.options.length) return { solved: false, grid, sweeps };
      for (let j = 0; j < SIZE; j++) {
        const i = line.idx[j];
        if (grid[i] !== -1) continue;
        const first = line.options[0][j];
        if (line.options.every((o) => o[j] === first)) {
          grid[i] = first ? 1 : 0;
          changed = true;
        }
      }
    }
  }
  return { solved: grid.every((v) => v !== -1), grid, sweeps };
}

/** Independent brute-force count (row layouts + column checks), capped at `limit`. Used by tests. */
export function countSolutions(rowClues: number[][], colClues: number[][], limit = 2): number {
  const rowOpts = rowClues.map((c) => arrangements(c));
  const grid: boolean[][] = [];
  let count = 0;
  const colOk = (rowsDone: number) =>
    colClues.every((clue, c) => {
      const col = grid.slice(0, rowsDone).map((row) => row[c]);
      const full = rowsDone === SIZE;
      const runs = cluesOf(col);
      if (full) return runs.length === clue.length && runs.every((x, k) => x === clue[k]);
      const open = col[rowsDone - 1];
      const closed = open ? runs.slice(0, -1) : runs;
      if (runs.length > clue.length) return false;
      if (!closed.every((x, k) => x === clue[k])) return false;
      if (open && runs[runs.length - 1] > clue[runs.length - 1]) return false;
      const used = runs.reduce((s, x) => s + x, 0);
      const need = clue.reduce((s, x) => s + x, 0);
      return need - used <= SIZE - rowsDone;
    });
  const go = (r: number) => {
    if (count >= limit) return;
    if (r === SIZE) {
      count++;
      return;
    }
    for (const opt of rowOpts[r]) {
      grid[r] = opt;
      if (colOk(r + 1)) go(r + 1);
      if (count >= limit) return;
    }
  };
  go(0);
  return count;
}

/** Same seed, same picture: a forest motif, maybe mirrored. */
export function generatePuzzle(seed: string): Puzzle {
  const rng = createRng(`nonogram:${seed}`);
  const motif = rng.pick(MOTIFS);
  const mirror = rng.chance(0.5);
  return puzzleFrom(motifGrid(motif, mirror), motif.name, motif.tint);
}

export function isSolved(marks: Mark[], p: Puzzle): boolean {
  return p.solution.every((f, i) => f === (marks[i] === FILL));
}

/** A line whose filled cells already match its clues exactly (shown as "done" next to the clue). */
export function lineMatches(marks: Mark[], axis: "row" | "col", k: number, clues: number[]): boolean {
  const runs = cluesOf(lineIndices(axis, k).map((i) => marks[i] === FILL));
  return runs.length === clues.length && runs.every((x, j) => x === clues[j]);
}

/** Share of the picture's filled cells the player has right, minus wrong fills (for onProgress). */
export function progressOf(marks: Mark[], p: Puzzle): number {
  const total = p.solution.filter(Boolean).length;
  let good = 0;
  let bad = 0;
  marks.forEach((m, i) => {
    if (m !== FILL) return;
    if (p.solution[i]) good++;
    else bad++;
  });
  return Math.max(0, Math.min(1, (good - bad) / total));
}
