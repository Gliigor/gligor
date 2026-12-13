import { createRng } from "../../kit";

/**
 * Vine Links (a flow puzzle): pairs of lettered dots on a grid. Join each pair
 * with a vine; vines can't cross, and together they must fill every square.
 *
 * Generation: a random path through every square (built with "backbite"
 * moves from a zig-zag), cut into pieces of 3–8 squares. Each piece's two
 * ends become a pair, so a full solution always exists.
 */
export const SIZE = 6;
export const CELLS = SIZE * SIZE;

export interface Puzzle {
  /** [a, b] cell indices of each pair's dots. */
  pairs: [number, number][];
  /** One full solution: the cells of each pair's vine, from a to b. */
  solution: number[][];
}

export const rowOf = (i: number) => Math.floor(i / SIZE);
export const colOf = (i: number) => i % SIZE;
export const adjacent = (a: number, b: number) => Math.abs(rowOf(a) - rowOf(b)) + Math.abs(colOf(a) - colOf(b)) === 1;

export function neighbours(i: number): number[] {
  const r = rowOf(i);
  const c = colOf(i);
  const out: number[] = [];
  if (r > 0) out.push(i - SIZE);
  if (r < SIZE - 1) out.push(i + SIZE);
  if (c > 0) out.push(i - 1);
  if (c < SIZE - 1) out.push(i + 1);
  return out;
}

function hamiltonianPath(seed: string): number[] {
  const rng = createRng(`flow:path:${seed}`);
  // zig-zag start
  let path: number[] = [];
  for (let r = 0; r < SIZE; r++) for (let k = 0; k < SIZE; k++) path.push(r * SIZE + (r % 2 ? SIZE - 1 - k : k));
  for (let step = 0; step < 900; step++) {
    const atEnd = rng.chance(0.5);
    if (!atEnd) path = path.slice().reverse();
    const last = path[path.length - 1];
    const prev = path[path.length - 2];
    const opts = neighbours(last).filter((n) => n !== prev);
    const n = rng.pick(opts);
    const k = path.indexOf(n);
    path = [...path.slice(0, k + 1), ...path.slice(k + 1).reverse()];
  }
  return path;
}

export function makePuzzle(seed: string): Puzzle {
  for (let attempt = 0; attempt < 20; attempt++) {
    const rng = createRng(`flow:cut:${seed}:${attempt}`);
    const path = hamiltonianPath(`${seed}:${attempt}`);
    const pieces: number[][] = [];
    let at = 0;
    while (at < path.length) {
      const left = path.length - at;
      let len = rng.range(3, 8);
      if (left - len < 3) len = left <= 8 ? left : left - 3;
      pieces.push(path.slice(at, at + len));
      at += len;
    }
    // A pair whose dots touch makes a dull puzzle; try another cut.
    if (pieces.length < 5 || pieces.length > 8 || pieces.some((p) => adjacent(p[0], p[p.length - 1]))) continue;
    return { pairs: pieces.map((p) => [p[0], p[p.length - 1]]), solution: pieces };
  }
  // Fallback (practically never): keep the last cut even with touching dots.
  const path = hamiltonianPath(seed);
  const pieces = [0, 6, 12, 18, 24, 30].map((s) => path.slice(s, s + 6));
  return { pairs: pieces.map((p) => [p[0], p[p.length - 1]]), solution: pieces };
}

/** Is this vine a finished link from one dot of its pair to the other? */
export function linked(puzzle: Puzzle, pair: number, vine: number[]): boolean {
  const [a, b] = puzzle.pairs[pair];
  if (vine.length < 2) return false;
  const ends = [vine[0], vine[vine.length - 1]];
  if (!(ends.includes(a) && ends.includes(b))) return false;
  return vine.every((c, i) => i === 0 || adjacent(vine[i - 1], c));
}

/** Every pair linked and every square used exactly once. */
export function isSolved(puzzle: Puzzle, vines: number[][]): boolean {
  if (!puzzle.pairs.every((_, k) => linked(puzzle, k, vines[k] ?? []))) return false;
  const used = vines.flat();
  return used.length === CELLS && new Set(used).size === CELLS;
}

export const CLEAN_BONUS = -10;
export const HINT_COST = 30;
export const scoreOf = (hints: number) => (hints ? hints * HINT_COST : CLEAN_BONUS);
