import { createRng } from "../../kit";

export const COLS = 8;
export const ROWS = 8;
export const MINES = 10;
export const CELLS = COLS * ROWS;

/** Safe squares the opening must leave for the player (keeps a round near 30-60s). */
const MIN_REMAINING = 16;
const MAX_REMAINING = 30;
/** After this many tries the opening-size window is dropped, so generation always ends. */
const STRICT_ATTEMPTS = 400;

export interface Puzzle {
  mines: boolean[];
  /** Neighbouring mine counts, for every square. */
  counts: number[];
  /** The square that is opened for the player at the start (always a 0). */
  start: number;
}

export interface Play {
  revealed: boolean[];
  flags: boolean[];
  status: "playing" | "won" | "lost";
  /** The mine that ended the round. */
  hit: number | null;
}

export const neighbours = (i: number): number[] => {
  const r = Math.floor(i / COLS);
  const c = i % COLS;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) out.push(rr * COLS + cc);
    }
  }
  return out;
};

const countsFor = (mines: boolean[]): number[] =>
  mines.map((_, i) => neighbours(i).filter((n) => mines[n]).length);

/** Flood-opens from "from": a 0 opens all its neighbours, recursively. Mines are never opened. */
function openFrom(counts: number[], mines: boolean[], revealed: boolean[], from: number) {
  const stack = [from];
  while (stack.length) {
    const i = stack.pop() as number;
    if (revealed[i] || mines[i]) continue;
    revealed[i] = true;
    if (counts[i] === 0) stack.push(...neighbours(i));
  }
}

export interface SolveResult {
  solved: boolean;
  /** Safe squares still closed after the opening. */
  remaining: number;
  /** Did the player need the "one number's squares sit inside another's" trick? */
  usedSubset: boolean;
}

/**
 * Plays the board by pure logic from the opening, using only what a person can see:
 *  1. a number with all its mines found: the rest of its squares are safe;
 *  2. a number whose closed squares are all mines: those are mines;
 *  3. two numbers where one's closed squares sit inside the other's: compare what is left.
 * Never uses the total mine count and never guesses. "solved" means every safe square
 * was reached by forced steps only, so the solution is unique.
 */
export function solve(puzzle: Puzzle): SolveResult {
  const { mines, counts, start } = puzzle;
  const revealed: boolean[] = Array(CELLS).fill(false);
  openFrom(counts, mines, revealed, start);
  const remaining = revealed.filter((r, i) => !r && !mines[i]).length;
  const known: boolean[] = Array(CELLS).fill(false);
  let usedSubset = false;

  const safe = (cells: number[]) => {
    for (const n of cells) {
      if (mines[n]) throw new Error("solver deduced a safe square that is a mine");
      openFrom(counts, mines, revealed, n);
    }
  };
  const flag = (cells: number[]) => {
    for (const n of cells) {
      if (!mines[n]) throw new Error("solver deduced a mine that is safe");
      known[n] = true;
    }
  };

  for (;;) {
    let progress = false;
    const cons: { cells: number[]; left: number }[] = [];
    for (let i = 0; i < CELLS; i++) {
      if (!revealed[i]) continue;
      const nb = neighbours(i);
      const closed = nb.filter((n) => !revealed[n] && !known[n]);
      if (!closed.length) continue;
      const left = counts[i] - nb.filter((n) => known[n]).length;
      if (left === 0) {
        safe(closed);
        progress = true;
      } else if (left === closed.length) {
        flag(closed);
        progress = true;
      } else cons.push({ cells: closed, left });
    }
    if (progress) continue;

    for (const a of cons) {
      for (const b of cons) {
        if (a === b || a.cells.length >= b.cells.length) continue;
        if (!a.cells.every((c) => b.cells.includes(c))) continue;
        const diff = b.cells.filter((c) => !a.cells.includes(c));
        const left = b.left - a.left;
        if (left === 0) {
          safe(diff);
        } else if (left === diff.length) {
          flag(diff);
        } else continue;
        progress = true;
        usedSubset = true;
      }
    }
    if (!progress) break;
  }

  const solved = mines.every((m, i) => m || revealed[i]);
  return { solved, remaining, usedSubset };
}

/** Same seed, same board, on every device. Always logic-solvable from the opening. */
export function makePuzzle(seed: string): Puzzle {
  for (let attempt = 0; ; attempt++) {
    const rng = createRng("minesweeper:" + seed + ":" + attempt);
    const start = rng.int(CELLS);
    const clear = new Set([start, ...neighbours(start)]);
    const spots = rng.shuffle(Array.from({ length: CELLS }, (_, i) => i).filter((i) => !clear.has(i)));
    const mines: boolean[] = Array(CELLS).fill(false);
    spots.slice(0, MINES).forEach((i) => {
      mines[i] = true;
    });
    const puzzle: Puzzle = { mines, counts: countsFor(mines), start };
    const result = solve(puzzle);
    if (!result.solved) continue;
    const sized = result.remaining >= MIN_REMAINING && result.remaining <= MAX_REMAINING;
    if (sized || attempt >= STRICT_ATTEMPTS) return puzzle;
  }
}

export function newPlay(puzzle: Puzzle): Play {
  const revealed: boolean[] = Array(CELLS).fill(false);
  openFrom(puzzle.counts, puzzle.mines, revealed, puzzle.start);
  return { revealed, flags: Array(CELLS).fill(false), status: "playing", hit: null };
}

export const safeTotal = (puzzle: Puzzle): number => CELLS - puzzle.mines.filter(Boolean).length;

export const safeLeft = (puzzle: Puzzle, play: Play): number =>
  play.revealed.filter((r, i) => !r && !puzzle.mines[i]).length;

export const flagsLeft = (play: Play): number => MINES - play.flags.filter(Boolean).length;

export const progress = (puzzle: Puzzle, play: Play): number =>
  (safeTotal(puzzle) - safeLeft(puzzle, play)) / safeTotal(puzzle);

/** Opens one closed, unflagged square. A mine ends the round. */
export function reveal(puzzle: Puzzle, play: Play, i: number): Play {
  if (play.status !== "playing" || play.revealed[i] || play.flags[i]) return play;
  if (puzzle.mines[i]) return { ...play, status: "lost", hit: i };
  const revealed = play.revealed.slice();
  openFrom(puzzle.counts, puzzle.mines, revealed, i);
  const flags = play.flags.map((f, k) => f && !revealed[k]);
  const next = { ...play, revealed, flags };
  return safeLeft(puzzle, next) === 0 ? { ...next, status: "won" } : next;
}

export function toggleFlag(play: Play, i: number): Play {
  if (play.status !== "playing" || play.revealed[i]) return play;
  const flags = play.flags.slice();
  flags[i] = !flags[i];
  return { ...play, flags };
}

/**
 * Chording: on an opened number whose flags match it, opens every other closed neighbour.
 * A wrong flag makes this hit a mine, like in the classic game.
 */
export function chord(puzzle: Puzzle, play: Play, i: number): Play {
  if (play.status !== "playing" || !play.revealed[i] || puzzle.counts[i] === 0) return play;
  const nb = neighbours(i);
  if (nb.filter((n) => play.flags[n]).length !== puzzle.counts[i]) return play;
  let next = play;
  for (const n of nb) {
    if (next.status !== "playing") break;
    if (!next.revealed[n] && !next.flags[n]) next = reveal(puzzle, next, n);
  }
  return next;
}

/** A tap on a square: opens a closed one, chords an opened number. */
export const dig = (puzzle: Puzzle, play: Play, i: number): Play =>
  play.revealed[i] ? chord(puzzle, play, i) : reveal(puzzle, play, i);
