import { createRng, type Rng } from "../../rng";

export const SIZE = 6;
export const CELLS = SIZE * SIZE;
export const HALF = SIZE / 2;

/** 0 empty, 1 sun, 2 moon. */
export type Cell = 0 | 1 | 2;
export const EMPTY = 0;
export const SUN = 1;
export const MOON = 2;

/** 0 no marker, 1 "=" (same), 2 "×" (opposite). */
export type Edge = 0 | 1 | 2;
export const SAME = 1;
export const DIFF = 2;

/**
 * Edge indexing:
 *  h[r * (SIZE - 1) + c] sits between (r, c) and (r, c + 1);
 *  v[r * SIZE + c] sits between (r, c) and (r + 1, c).
 */
export interface Puzzle {
  solution: Cell[];
  givens: Cell[];
  h: Edge[];
  v: Edge[];
}

export const rowOf = (i: number) => Math.floor(i / SIZE);
export const colOf = (i: number) => i % SIZE;
export const hIndex = (r: number, c: number) => r * (SIZE - 1) + c;
export const vIndex = (r: number, c: number) => r * SIZE + c;
const other = (x: Cell): Cell => (x === SUN ? MOON : SUN);

/** Cell indices of the 12 lines: rows 0-5, then columns 0-5. */
export const LINES: number[][] = [
  ...Array.from({ length: SIZE }, (_, r) => Array.from({ length: SIZE }, (_, c) => r * SIZE + c)),
  ...Array.from({ length: SIZE }, (_, c) => Array.from({ length: SIZE }, (_, r) => r * SIZE + c)),
];

/** Every edge as [cellA, cellB, kind, index]. */
interface EdgeRef { a: number; b: number; kind: "h" | "v"; idx: number }
export const EDGES: EdgeRef[] = [
  ...Array.from({ length: SIZE * (SIZE - 1) }, (_, k) => {
    const r = Math.floor(k / (SIZE - 1));
    const c = k % (SIZE - 1);
    return { a: r * SIZE + c, b: r * SIZE + c + 1, kind: "h" as const, idx: k };
  }),
  ...Array.from({ length: (SIZE - 1) * SIZE }, (_, k) => {
    const r = Math.floor(k / SIZE);
    const c = k % SIZE;
    return { a: r * SIZE + c, b: (r + 1) * SIZE + c, kind: "v" as const, idx: k };
  }),
];

/** All 14 valid lines: three suns, three moons, never three equal in a row. */
export const VALID_LINES: Cell[][] = (() => {
  const out: Cell[][] = [];
  for (let m = 0; m < 1 << SIZE; m++) {
    const line = Array.from({ length: SIZE }, (_, i) => ((m >> i) & 1 ? SUN : MOON)) as Cell[];
    if (line.filter((x) => x === SUN).length !== HALF) continue;
    if (line.some((x, i) => i >= 2 && x === line[i - 1] && x === line[i - 2])) continue;
    out.push(line);
  }
  return out;
})();

/** A random full grid that obeys the balance and no-three rules. */
export function randomSolution(rng: Rng): Cell[] {
  const rows: Cell[][] = [];
  const fits = (row: Cell[]) => {
    for (let c = 0; c < SIZE; c++) {
      const col = [...rows.map((r) => r[c]), row[c]];
      if (col.filter((x) => x === row[c]).length > HALF) return false;
      const n = col.length;
      if (n >= 3 && col[n - 1] === col[n - 2] && col[n - 2] === col[n - 3]) return false;
    }
    return true;
  };
  const place = (): boolean => {
    if (rows.length === SIZE) return true;
    for (const row of rng.shuffle(VALID_LINES)) {
      if (!fits(row)) continue;
      rows.push(row);
      if (place()) return true;
      rows.pop();
    }
    return false;
  };
  place();
  return rows.flat();
}

/** What the basic rules force on the empty cell at k of a line: no three in a row, three of a kind fills the rest. */
function lineDeduction(vals: Cell[], k: number): Cell {
  const at = (j: number) => (j >= 0 && j < SIZE ? vals[j] : EMPTY);
  for (const [x, y] of [[k - 2, k - 1], [k + 1, k + 2], [k - 1, k + 1]]) {
    if (at(x) && at(x) === at(y)) return other(at(x));
  }
  for (const sym of [SUN, MOON] as Cell[]) {
    if (vals.filter((v) => v === sym).length === HALF) return other(sym);
  }
  return EMPTY;
}

/**
 * The human solver. It only repeats the three rules printed on the box:
 * an = or × marker next to a known cell, two equal symbols force the cells
 * either side (and the gap in X_X), and a row or column with three of a kind
 * gets the other symbol everywhere else. Every step is one of those, so a
 * puzzle it fills never needs a guess, and the solution it reaches is unique.
 * Returns the filled grid, or null when it gets stuck or hits a contradiction.
 */
export function solveLogically(p: Pick<Puzzle, "givens" | "h" | "v">): Cell[] | null {
  const g = p.givens.slice() as Cell[];
  let changed = true;
  while (changed) {
    changed = false;
    for (const { a, b, kind, idx } of EDGES) {
      const e = kind === "h" ? p.h[idx] : p.v[idx];
      if (!e) continue;
      const [x, y] = [g[a], g[b]];
      if (x && y) {
        if ((x === y) !== (e === SAME)) return null;
      } else if (x || y) {
        const known = (x || y) as Cell;
        g[x ? b : a] = e === SAME ? known : other(known);
        changed = true;
      }
    }
    for (const cells of LINES) {
      const vals = cells.map((ci) => g[ci]);
      if (vals.filter((v) => v === SUN).length > HALF || vals.filter((v) => v === MOON).length > HALF) return null;
      for (let k = 0; k < SIZE; k++) {
        if (vals[k]) continue;
        const v = lineDeduction(vals, k);
        if (v) {
          g[cells[k]] = vals[k] = v;
          changed = true;
        }
      }
    }
  }
  return g.every((x) => x) && findViolations(g, p).cells.size === 0 ? g : null;
}

/** Counts solutions by brute force (independent of the logical solver), up to `limit`. */
export function countSolutions(p: Pick<Puzzle, "givens" | "h" | "v">, limit = 2): number {
  let count = 0;
  const rows: Cell[][] = [];
  const rowOk = (row: Cell[], r: number) => {
    for (let c = 0; c < SIZE; c++) {
      const giv = p.givens[r * SIZE + c];
      if (giv && giv !== row[c]) return false;
      if (c < SIZE - 1) {
        const e = p.h[hIndex(r, c)];
        if (e && (row[c] === row[c + 1]) !== (e === SAME)) return false;
      }
      if (r > 0) {
        const e = p.v[vIndex(r - 1, c)];
        if (e && (rows[r - 1][c] === row[c]) !== (e === SAME)) return false;
      }
      const col = [...rows.map((x) => x[c]), row[c]];
      if (col.filter((x) => x === row[c]).length > HALF) return false;
      const n = col.length;
      if (n >= 3 && col[n - 1] === col[n - 2] && col[n - 2] === col[n - 3]) return false;
    }
    return true;
  };
  const go = () => {
    if (count >= limit) return;
    if (rows.length === SIZE) {
      count++;
      return;
    }
    for (const row of VALID_LINES) {
      if (!rowOk(row, rows.length)) continue;
      rows.push(row);
      go();
      rows.pop();
    }
  };
  go();
  return count;
}

export const MIN_GIVENS = 4;
export const MAX_GIVENS = 10;
export const MIN_MARKS = 6;
export const MAX_MARKS = 12;

type Clue = { kind: "g" | "h" | "v"; i: number };

function carve(solution: Cell[], rng: Rng): Puzzle {
  const p: Puzzle = {
    solution,
    givens: solution.slice(),
    h: Array.from({ length: SIZE * (SIZE - 1) }, (_, k) => {
      const r = Math.floor(k / (SIZE - 1));
      const c = k % (SIZE - 1);
      return solution[r * SIZE + c] === solution[r * SIZE + c + 1] ? SAME : DIFF;
    }) as Edge[],
    v: Array.from({ length: (SIZE - 1) * SIZE }, (_, k) => (solution[k] === solution[k + SIZE] ? SAME : DIFF)) as Edge[],
  };
  const clues: Clue[] = rng.shuffle([
    ...Array.from({ length: CELLS }, (_, i) => ({ kind: "g" as const, i })),
    ...Array.from({ length: p.h.length }, (_, i) => ({ kind: "h" as const, i })),
    ...Array.from({ length: p.v.length }, (_, i) => ({ kind: "v" as const, i })),
  ]);
  let givens = CELLS;
  let marks = p.h.length + p.v.length;
  for (const clue of clues) {
    if (clue.kind === "g" ? givens <= MIN_GIVENS : marks <= MIN_MARKS) continue;
    const arr: number[] = clue.kind === "g" ? p.givens : clue.kind === "h" ? p.h : p.v;
    const keep = arr[clue.i];
    arr[clue.i] = 0;
    if (solveLogically(p)) {
      if (clue.kind === "g") givens--;
      else marks--;
    } else arr[clue.i] = keep;
  }
  return p;
}

export const markCount = (p: Pick<Puzzle, "h" | "v">) => p.h.filter(Boolean).length + p.v.filter(Boolean).length;
export const givenCount = (p: Pick<Puzzle, "givens">) => p.givens.filter(Boolean).length;

/** Same seed, same puzzle. Always uniquely solvable by the basic rules alone. */
export function generatePuzzle(seed: string): Puzzle {
  let fallback: Puzzle | null = null;
  for (let attempt = 0; attempt < 50; attempt++) {
    const rng = createRng(attempt ? `tango:${seed}:${attempt}` : `tango:${seed}`);
    const p = carve(randomSolution(rng), rng);
    const g = givenCount(p);
    const m = markCount(p);
    if (g <= MAX_GIVENS && m <= MAX_MARKS) return p;
    fallback ??= p;
  }
  return fallback as Puzzle;
}

export interface Violations {
  /** Cells that break a rule. */
  cells: Set<number>;
  /** Broken "h" / "v" markers. */
  h: Set<number>;
  v: Set<number>;
  /** Short reasons, for the status line. */
  reasons: string[];
}

/** Rule breaks in the player's grid: three in a row, more than three of a kind, broken markers. */
export function findViolations(grid: Cell[], p: Pick<Puzzle, "h" | "v">): Violations {
  const out: Violations = { cells: new Set(), h: new Set(), v: new Set(), reasons: [] };
  const reasons = new Set<string>();
  LINES.forEach((cells, li) => {
    const vals = cells.map((i) => grid[i]);
    for (let k = 2; k < SIZE; k++) {
      if (vals[k] && vals[k] === vals[k - 1] && vals[k] === vals[k - 2]) {
        [k - 2, k - 1, k].forEach((j) => out.cells.add(cells[j]));
        reasons.add("Three in a row");
      }
    }
    for (const sym of [SUN, MOON] as Cell[]) {
      if (vals.filter((x) => x === sym).length > HALF) {
        cells.forEach((ci) => grid[ci] === sym && out.cells.add(ci));
        reasons.add(`More than 3 ${sym === SUN ? "suns" : "moons"} in a ${li < SIZE ? "row" : "column"}`);
      }
    }
  });
  for (const { a, b, kind, idx } of EDGES) {
    const e = kind === "h" ? p.h[idx] : p.v[idx];
    if (!e || !grid[a] || !grid[b]) continue;
    if ((grid[a] === grid[b]) !== (e === SAME)) {
      out[kind].add(idx);
      out.cells.add(a);
      out.cells.add(b);
      reasons.add(e === SAME ? "= needs the same symbol" : "× needs different symbols");
    }
  }
  out.reasons = [...reasons];
  return out;
}

export const isFull = (grid: Cell[]) => grid.every((x) => x !== EMPTY);

/** Solved when the grid is full and breaks no rule (the solution is unique, so that's the answer). */
export const isSolved = (grid: Cell[], p: Pick<Puzzle, "h" | "v">) =>
  isFull(grid) && findViolations(grid, p).cells.size === 0;

/** empty -> sun -> moon -> empty */
export const cycle = (x: Cell): Cell => ((x + 1) % 3) as Cell;
