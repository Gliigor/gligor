import { createRng } from "../../rng";

export const COLS = 4;
export const ROWS = 4;
export const PAIRS = (COLS * ROWS) / 2;
/** How long a mismatched pair stays face up before it turns back (a new tap hides it sooner). */
export const MISMATCH_MS = 900;

/** Forest and water symbols. Every board uses PAIRS of them, each exactly twice. */
export const SYMBOLS = [
  "pine",
  "leaf",
  "sprout",
  "clover",
  "fish",
  "droplet",
  "waves",
  "shell",
  "bird",
  "feather",
  "snail",
  "squirrel",
  "rabbit",
  "turtle",
  "moon",
  "flower",
] as const;
export type SymbolId = (typeof SYMBOLS)[number];

export interface PairsState {
  /** Symbol on each card, row by row. */
  cards: SymbolId[];
  matched: boolean[];
  /** Face-up cards that are not matched yet: 0, 1 or 2 (a mismatch waiting to turn back). */
  open: number[];
  /** Turns taken (one per second card flipped). */
  moves: number;
}

/** Seeded board: PAIRS distinct symbols, each placed twice, shuffled. */
export function dealCards(seed: string): SymbolId[] {
  const rng = createRng(`pairs:${seed}`);
  const chosen = rng.shuffle(SYMBOLS).slice(0, PAIRS);
  return rng.shuffle([...chosen, ...chosen]);
}

export function newGame(seed: string): PairsState {
  const cards = dealCards(seed);
  return { cards, matched: cards.map(() => false), open: [], moves: 0 };
}

export const isFaceUp = (s: PairsState, i: number) => s.matched[i] || s.open.includes(i);

export const pairsFound = (s: PairsState) => s.matched.filter(Boolean).length / 2;

export const isSolved = (s: PairsState) => s.matched.every(Boolean);

/** True while two different symbols are face up, waiting to be turned back. */
export const isMismatch = (s: PairsState) => s.open.length === 2;

/** Turns a mismatched pair back face down. */
export const hideMismatch = (s: PairsState): PairsState => (isMismatch(s) ? { ...s, open: [] } : s);

/**
 * Flips card i. Flipping during a mismatch turns that pair back first, so a fast
 * player never has to wait. Flipping a face-up or matched card does nothing.
 */
export function flip(state: PairsState, i: number): PairsState {
  if (i < 0 || i >= state.cards.length) return state;
  const s = hideMismatch(state);
  if (isFaceUp(s, i)) return s;
  if (s.open.length === 0) return { ...s, open: [i] };
  const first = s.open[0];
  const moves = s.moves + 1;
  if (s.cards[first] === s.cards[i]) {
    const matched = s.matched.slice();
    matched[first] = matched[i] = true;
    return { ...s, matched, open: [], moves };
  }
  return { ...s, open: [first, i], moves };
}

/** Grid cursor for arrow keys; stays inside the board. */
export function moveCursor(i: number, key: string): number {
  const r = Math.floor(i / COLS);
  const c = i % COLS;
  if (key === "ArrowLeft") return c > 0 ? i - 1 : i;
  if (key === "ArrowRight") return c < COLS - 1 ? i + 1 : i;
  if (key === "ArrowUp") return r > 0 ? i - COLS : i;
  if (key === "ArrowDown") return r < ROWS - 1 ? i + COLS : i;
  if (key === "Home") return r * COLS;
  if (key === "End") return r * COLS + COLS - 1;
  return i;
}
