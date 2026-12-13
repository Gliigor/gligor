import { createRng, type Rng } from "../../kit";

/** Grid size: 7x7 with 7 coloured regions. */
export const SIZE = 7;

export interface Puzzle {
  size: number;
  /** Region id (0..size-1) for every cell, row-major. */
  regions: number[];
  /** Solution column for every row. */
  solution: number[];
}

/** Cell states on the player's board. */
export const EMPTY = 0;
export const MARK = 1;
export const QUEEN = 2;
export type CellState = typeof EMPTY | typeof MARK | typeof QUEEN;

/** Kinds of deduction a generated puzzle needs (see logicSolve): at least "groups", at most "lookahead". */
export const MIN_LEVEL = 2;
export const MAX_LEVEL = 3;
const MAX_ATTEMPTS = 200;
const MAX_REPAIRS = 40;

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Cells a queen on each cell rules out: its row, column, region and the 8 touching cells. */
export function attackTable(n: number, regions: number[]): number[][] {
  return range(n * n).map((i) => {
    const r = Math.floor(i / n);
    const c = i % n;
    return range(n * n).filter((j) => {
      if (j === i) return false;
      const rj = Math.floor(j / n);
      const cj = j % n;
      return rj === r || cj === c || regions[j] === regions[i] || (Math.abs(rj - r) <= 1 && Math.abs(cj - c) <= 1);
    });
  });
}

/** A random placement of n non-touching queens, one per row and column. */
function placeQueens(n: number, rng: Rng): number[] | null {
  const cols: number[] = [];
  const used = new Array<boolean>(n).fill(false);
  const go = (r: number): boolean => {
    if (r === n) return true;
    for (const c of rng.shuffle(range(n))) {
      if (used[c] || (r > 0 && Math.abs(cols[r - 1] - c) <= 1)) continue;
      used[c] = true;
      cols[r] = c;
      if (go(r + 1)) return true;
      used[c] = false;
    }
    return false;
  };
  return go(0) ? cols : null;
}

const neighbours4 = (n: number, i: number) => {
  const r = Math.floor(i / n);
  const c = i % n;
  const out: number[] = [];
  if (r > 0) out.push(i - n);
  if (r < n - 1) out.push(i + n);
  if (c > 0) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  return out;
};

/** Grows one connected region around each queen until the grid is covered. Region sizes vary by a random weight. */
function growRegions(n: number, queens: number[], rng: Rng): number[] {
  const regions = new Array<number>(n * n).fill(-1);
  const weight = queens.map(() => 0.2 + rng.next() * 1.8);
  queens.forEach((c, r) => (regions[r * n + c] = r));
  for (let left = n * n - n; left > 0; left--) {
    const options: [number, number][] = [];
    for (let i = 0; i < n * n; i++) {
      if (regions[i] !== -1) continue;
      const near = new Set(neighbours4(n, i).map((j) => regions[j]).filter((g) => g !== -1));
      near.forEach((g) => options.push([i, g]));
    }
    let x = rng.next() * options.reduce((s, o) => s + weight[o[1]], 0);
    let pick = options[options.length - 1];
    for (const o of options) {
      x -= weight[o[1]];
      if (x < 0) {
        pick = o;
        break;
      }
    }
    regions[pick[0]] = pick[1];
  }
  return regions;
}

/** All solutions (columns per row), stopping at `limit`. */
export function findSolutions(n: number, regions: number[], limit = 2): number[][] {
  const usedCol = new Array<boolean>(n).fill(false);
  const usedReg = new Array<boolean>(n).fill(false);
  const cols: number[] = [];
  const out: number[][] = [];
  const go = (r: number) => {
    if (out.length >= limit) return;
    if (r === n) {
      out.push(cols.slice());
      return;
    }
    for (let c = 0; c < n; c++) {
      const g = regions[r * n + c];
      if (usedCol[c] || usedReg[g] || (r > 0 && Math.abs(cols[r - 1] - c) <= 1)) continue;
      usedCol[c] = usedReg[g] = true;
      cols[r] = c;
      go(r + 1);
      usedCol[c] = usedReg[g] = false;
    }
  };
  go(0);
  return out;
}

export const countSolutions = (n: number, regions: number[], limit = 2) => findSolutions(n, regions, limit).length;

/** Is region `g` still one connected piece once `without` is taken out? */
function connectedWithout(n: number, regions: number[], g: number, without: number): boolean {
  const cells = range(n * n).filter((i) => regions[i] === g && i !== without);
  if (cells.length === 0) return false;
  const seen = new Set([cells[0]]);
  const stack = [cells[0]];
  while (stack.length) {
    const i = stack.pop()!;
    for (const j of neighbours4(n, i)) {
      if (j !== without && regions[j] === g && !seen.has(j)) {
        seen.add(j);
        stack.push(j);
      }
    }
  }
  return seen.size === cells.length;
}

/**
 * Reshapes regions until `queens` is the only solution: while another solution exists,
 * hand one of its queen cells to a neighbouring region. That other solution then has two
 * queens in one region, and the intended one is untouched. Null if it gets stuck.
 */
function makeUnique(n: number, regions: number[], queens: number[], rng: Rng): number[] | null {
  const own = new Set(queens.map((c, r) => r * n + c));
  for (let k = 0; k < MAX_REPAIRS; k++) {
    const other = findSolutions(n, regions, 2).find((s) => s.some((c, r) => c !== queens[r]));
    if (!other) return regions;
    const cells = rng.shuffle(other.map((c, r) => r * n + c).filter((i) => !own.has(i)));
    let moved = false;
    for (const i of cells) {
      const targets = [...new Set(neighbours4(n, i).map((j) => regions[j]))].filter((g) => g !== regions[i]);
      if (!targets.length || !connectedWithout(n, regions, regions[i], i)) continue;
      regions[i] = rng.pick(targets);
      moved = true;
      break;
    }
    if (!moved) return null;
  }
  return null;
}

/**
 * Solves the way a person would, and reports the hardest kind of step it needed:
 *   1 = a row, column or region has a single free cell left;
 *   2 = k regions sit inside k rows (or columns), or k rows/columns inside k regions,
 *       so the rest of those lines/regions is crossed out;
 *   3 = a cell is crossed out because a queen there would leave some row, column or region empty.
 * Every step is forced, so a board this solves has exactly one solution and needs no guessing.
 */
export function logicSolve(n: number, regions: number[]): { solved: boolean; level: number; steps: number[] } {
  const att = attackTable(n, regions);
  const cand = new Array<boolean>(n * n).fill(true);
  const units: number[][] = [];
  for (let k = 0; k < n; k++) {
    units.push(range(n).map((c) => k * n + c));
    units.push(range(n).map((r) => r * n + k));
  }
  const regionCells: number[][] = range(n).map(() => []);
  regions.forEach((g, i) => regionCells[g].push(i));
  units.push(...regionCells);
  const queen = new Array<boolean>(n * n).fill(false);
  const done = (u: number[]) => u.some((i) => queen[i]);
  const steps = [0, 0, 0, 0];
  let placed = 0;

  const place = (i: number) => {
    queen[i] = true;
    cand[i] = false;
    placed++;
    for (const j of att[i]) cand[j] = false;
  };

  const singles = (): boolean | null => {
    for (const u of units) {
      if (done(u)) continue;
      const left = u.filter((i) => cand[i]);
      if (left.length === 0) return null;
      if (left.length === 1) {
        place(left[0]);
        return true;
      }
    }
    return false;
  };

  const lineOf = [(i: number) => Math.floor(i / n), (i: number) => i % n];
  const strike = (keep: (i: number) => boolean, hit: (i: number) => boolean) => {
    let changed = false;
    for (let i = 0; i < n * n; i++) {
      if (cand[i] && hit(i) && !keep(i)) {
        cand[i] = false;
        changed = true;
      }
    }
    return changed;
  };

  const groups = (): boolean => {
    const openRegions = range(n).filter((g) => !done(regionCells[g]));
    for (const line of lineOf) {
      const openLines = range(n).filter((k) => !queen.some((q, i) => q && line(i) === k));
      for (let mask = 1; mask < 1 << openRegions.length; mask++) {
        const regs = new Set(openRegions.filter((_, x) => mask & (1 << x)));
        if (regs.size >= openRegions.length) continue;
        const lines = new Set<number>();
        for (let i = 0; i < n * n; i++) if (cand[i] && regs.has(regions[i])) lines.add(line(i));
        if (lines.size === regs.size && strike((i) => regs.has(regions[i]), (i) => lines.has(line(i)))) return true;
      }
      for (let mask = 1; mask < 1 << openLines.length; mask++) {
        const lines = new Set(openLines.filter((_, x) => mask & (1 << x)));
        if (lines.size >= openLines.length) continue;
        const regs = new Set<number>();
        for (let i = 0; i < n * n; i++) if (cand[i] && lines.has(line(i))) regs.add(regions[i]);
        if (regs.size === lines.size && strike((i) => lines.has(line(i)), (i) => regs.has(regions[i]))) return true;
      }
    }
    return false;
  };

  const lookahead = (): boolean => {
    for (let i = 0; i < n * n; i++) {
      if (!cand[i]) continue;
      const gone = new Set(att[i]);
      gone.add(i);
      if (units.some((u) => !done(u) && !u.includes(i) && u.every((j) => !cand[j] || gone.has(j)))) {
        cand[i] = false;
        return true;
      }
    }
    return false;
  };

  while (placed < n) {
    const s = singles();
    if (s === null) break;
    if (s) steps[1]++;
    else if (groups()) steps[2]++;
    else if (lookahead()) steps[3]++;
    else break;
  }
  const level = steps[3] ? 3 : steps[2] ? 2 : 1;
  return { solved: placed === n, level, steps };
}

/** One generation attempt; null when the board isn't a fair puzzle. */
export function tryPuzzle(n: number, rng: Rng, minLevel = MIN_LEVEL, maxLevel = MAX_LEVEL): (Puzzle & { level: number }) | null {
  const queens = placeQueens(n, rng);
  if (!queens) return null;
  const regions = makeUnique(n, growRegions(n, queens, rng), queens, rng);
  if (!regions) return null;
  const res = logicSolve(n, regions);
  if (!res.solved || res.level < minLevel || res.level > maxLevel) return null;
  return { size: n, regions, solution: queens, level: res.level };
}

/** The puzzle for a round seed. Same seed, same board, on every device. */
export function makePuzzle(seed: string, n = SIZE): Puzzle {
  for (const minLevel of [MIN_LEVEL, 1]) {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const p = tryPuzzle(n, createRng(`queens:${seed}:${attempt}`), minLevel);
      if (p) return { size: p.size, regions: p.regions, solution: p.solution };
    }
  }
  return makePuzzle(`${seed}:again`, n);
}

/** Cells whose queen breaks a rule: shares a row, column or region with another queen, or touches one. */
export function conflicts(n: number, regions: number[], board: readonly CellState[]): Set<number> {
  const queens = board.flatMap((s, i) => (s === QUEEN ? [i] : []));
  const bad = new Set<number>();
  for (let a = 0; a < queens.length; a++) {
    for (let b = a + 1; b < queens.length; b++) {
      const i = queens[a];
      const j = queens[b];
      const ri = Math.floor(i / n);
      const rj = Math.floor(j / n);
      const ci = i % n;
      const cj = j % n;
      if (ri === rj || ci === cj || regions[i] === regions[j] || (Math.abs(ri - rj) <= 1 && Math.abs(ci - cj) <= 1)) {
        bad.add(i);
        bad.add(j);
      }
    }
  }
  return bad;
}

/** Solved when every row has a queen and none of them clash. */
export function isSolved(n: number, regions: number[], board: readonly CellState[]): boolean {
  return board.filter((s) => s === QUEEN).length === n && conflicts(n, regions, board).size === 0;
}

/** Tap cycle: empty -> X -> queen -> empty. */
export const nextState = (s: CellState): CellState => (s === EMPTY ? MARK : s === MARK ? QUEEN : EMPTY);

/** Everything the player changes during a round. Kept in a reducer so fast key presses never read stale state. */
export interface PlayState {
  board: CellState[];
  history: CellState[][];
  cursor: number;
  won: boolean;
  /** Whether the running drag already saved an undo step. */
  dragSaved: boolean;
}

export type PlayAction =
  | { type: "cycle"; i?: number }
  | { type: "toggle"; to: typeof MARK | typeof QUEEN }
  | { type: "erase" }
  | { type: "move"; dr: number; dc: number }
  | { type: "cursor"; i: number }
  | { type: "paint"; cells: number[]; to: typeof EMPTY | typeof MARK; begin: boolean }
  | { type: "undo" }
  | { type: "clear" };

const UNDO_LIMIT = 200;

export const newPlay = (n: number): PlayState => ({ board: new Array(n * n).fill(EMPTY), history: [], cursor: 0, won: false, dragSaved: false });

export function play(p: Puzzle, s: PlayState, a: PlayAction): PlayState {
  const n = p.size;
  if (a.type === "cursor") return a.i === s.cursor ? s : { ...s, cursor: a.i };
  if (a.type === "move") {
    const r = Math.min(n - 1, Math.max(0, Math.floor(s.cursor / n) + a.dr));
    const c = Math.min(n - 1, Math.max(0, (s.cursor % n) + a.dc));
    return { ...s, cursor: r * n + c };
  }
  if (s.won) return s;
  const commit = (board: CellState[], cursor = s.cursor, saveUndo = true, dragSaved = s.dragSaved): PlayState => {
    if (board.every((x, i) => x === s.board[i])) return cursor === s.cursor ? s : { ...s, cursor };
    const history = saveUndo ? [...s.history.slice(1 - UNDO_LIMIT), s.board] : s.history;
    return { board, history, cursor, won: isSolved(n, p.regions, board), dragSaved };
  };
  const withCell = (i: number, to: CellState) => {
    const board = s.board.slice();
    board[i] = to;
    return board;
  };
  switch (a.type) {
    case "cycle": {
      const i = a.i ?? s.cursor;
      return commit(withCell(i, nextState(s.board[i])), i);
    }
    case "toggle":
      return commit(withCell(s.cursor, s.board[s.cursor] === a.to ? EMPTY : a.to));
    case "erase":
      return commit(withCell(s.cursor, EMPTY));
    case "paint": {
      const from = a.to === MARK ? EMPTY : MARK;
      const board = s.board.map((x, i) => (x === from && a.cells.includes(i) ? a.to : x));
      const saved = a.begin ? false : s.dragSaved;
      const next = commit(board, s.cursor, !saved, true);
      return next === s && a.begin ? { ...s, dragSaved: false } : next;
    }
    case "undo":
      if (!s.history.length) return s;
      return { ...s, board: s.history[s.history.length - 1], history: s.history.slice(0, -1) };
    case "clear":
      return commit(new Array(n * n).fill(EMPTY));
  }
}
