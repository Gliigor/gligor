import { createRng } from "../../kit";

export const SIZE = 6;
export const BOX_ROWS = 2;
export const BOX_COLS = 3;
export const CELLS = SIZE * SIZE;
export const GIVENS = 18;

/** A grid is 36 digits, row-major. 0 = empty. */
export type Grid = number[];

export interface Puzzle {
  puzzle: Grid;
  solution: Grid;
}

export const rowOf = (i: number) => Math.floor(i / SIZE);
export const colOf = (i: number) => i % SIZE;
export const boxOf = (i: number) => Math.floor(rowOf(i) / BOX_ROWS) * (SIZE / BOX_COLS) + Math.floor(colOf(i) / BOX_COLS);

const PEERS: number[][] = Array.from({ length: CELLS }, (_, i) => {
  const out: number[] = [];
  for (let j = 0; j < CELLS; j++) {
    if (j !== i && (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i))) out.push(j);
  }
  return out;
});

export const peersOf = (i: number): readonly number[] => PEERS[i];

const ALL = (1 << SIZE) - 1;
const bit = (d: number) => 1 << (d - 1);

/** Bitmask of digits still allowed in cell i of grid g. */
function candidates(g: Grid, i: number): number {
  let used = 0;
  for (const p of PEERS[i]) if (g[p]) used |= bit(g[p]);
  return ALL & ~used;
}

const popcount = (m: number) => {
  let n = 0;
  for (; m; m &= m - 1) n++;
  return n;
};

/** Counts solutions of g, stopping at `limit`. Picks the most constrained cell first. */
export function countSolutions(g: Grid, limit = 2): number {
  const work = g.slice();
  let count = 0;
  const go = () => {
    let best = -1;
    let bestMask = 0;
    let bestN = 99;
    for (let i = 0; i < CELLS; i++) {
      if (work[i]) continue;
      const m = candidates(work, i);
      const n = popcount(m);
      if (n < bestN) {
        best = i;
        bestMask = m;
        bestN = n;
        if (n <= 1) break;
      }
    }
    if (best < 0) {
      count++;
      return;
    }
    for (let d = 1; d <= SIZE && count < limit; d++) {
      if (!(bestMask & bit(d))) continue;
      work[best] = d;
      go();
      work[best] = 0;
    }
  };
  go();
  return count;
}

/** Solves g with naked and hidden singles only (the way a human would). Returns the solved grid or null. */
export function solveBySingles(g: Grid): Grid | null {
  const work = g.slice();
  let progress = true;
  while (progress) {
    progress = false;
    for (let i = 0; i < CELLS; i++) {
      if (work[i]) continue;
      const m = candidates(work, i);
      if (m === 0) return null;
      if (popcount(m) === 1) {
        work[i] = Math.log2(m) + 1;
        progress = true;
      }
    }
    const units: number[][] = [];
    for (let r = 0; r < SIZE; r++) units.push(Array.from({ length: SIZE }, (_, c) => r * SIZE + c));
    for (let c = 0; c < SIZE; c++) units.push(Array.from({ length: SIZE }, (_, r) => r * SIZE + c));
    for (let b = 0; b < SIZE; b++) units.push(Array.from({ length: CELLS }, (_, i) => i).filter((i) => boxOf(i) === b));
    for (const unit of units) {
      for (let d = 1; d <= SIZE; d++) {
        if (unit.some((i) => work[i] === d)) continue;
        const spots = unit.filter((i) => !work[i] && candidates(work, i) & bit(d));
        if (spots.length === 1) {
          work[spots[0]] = d;
          progress = true;
        }
      }
    }
  }
  return work.every(Boolean) ? work : null;
}

function randomSolution(rng: ReturnType<typeof createRng>): Grid {
  const g: Grid = new Array(CELLS).fill(0);
  const fill = (i: number): boolean => {
    if (i === CELLS) return true;
    const digits = rng.shuffle([1, 2, 3, 4, 5, 6]);
    const m = candidates(g, i);
    for (const d of digits) {
      if (!(m & bit(d))) continue;
      g[i] = d;
      if (fill(i + 1)) return true;
    }
    g[i] = 0;
    return false;
  };
  fill(0);
  return g;
}

/**
 * Seed -> puzzle. The solution is always unique and solvable with singles only,
 * so a racer never has to guess. Deterministic: retries use derived seeds.
 */
export function generatePuzzle(seed: string): Puzzle {
  for (let attempt = 0; ; attempt++) {
    const rng = createRng(`sudoku6:${seed}:${attempt}`);
    const solution = randomSolution(rng);
    const puzzle = solution.slice();
    let givens = CELLS;
    for (const i of rng.shuffle(Array.from({ length: CELLS }, (_, k) => k))) {
      if (givens <= GIVENS) break;
      const keep = puzzle[i];
      puzzle[i] = 0;
      if (solveBySingles(puzzle)) givens--;
      else puzzle[i] = keep;
    }
    if (givens === GIVENS) return { puzzle, solution };
    if (attempt > 200) return { puzzle, solution };
  }
}

/** Cells whose digit repeats in their row, column or box. */
export function findConflicts(g: Grid): Set<number> {
  const bad = new Set<number>();
  for (let i = 0; i < CELLS; i++) {
    if (!g[i]) continue;
    for (const p of PEERS[i]) {
      if (g[p] === g[i]) {
        bad.add(i);
        break;
      }
    }
  }
  return bad;
}

/** Solved = every cell filled and no repeats (with a unique solution that equals the answer). */
export function isSolved(g: Grid): boolean {
  return g.every((d) => d >= 1 && d <= SIZE) && findConflicts(g).size === 0;
}

/** Index of the next empty cell after `from` (wrapping), or -1. */
export function nextEmpty(g: Grid, from: number): number {
  for (let k = 1; k <= CELLS; k++) {
    const i = (from + k) % CELLS;
    if (!g[i]) return i;
  }
  return -1;
}
