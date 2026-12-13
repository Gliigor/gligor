import { createRng } from "../../kit";
import { isValidGuess } from "../wordle/logic";
import { ANSWERS as ANSWERS5 } from "../wordle/words";
import { ANSWERS6, VALID6 } from "./data";

/**
 * Firefly Letters: the letters of a word light up one by one in a jumble,
 * then go dark. Type any real word that uses exactly those letters.
 */
export interface Puzzle {
  word: string;
  /** The letters in the order they light up (never the word itself). */
  order: string[];
  /** Where each letter glows, as percentages of the board. */
  spots: { x: number; y: number }[];
}

const five = ANSWERS5.split(" ");
const six = ANSWERS6.split(" ");
let valid6: Set<string> | null = null;

export function makePuzzle(seed: string): Puzzle {
  const rng = createRng(`scramble:${seed}`);
  const word = rng.chance(0.55) ? rng.pick(five) : rng.pick(six);
  let order = rng.shuffle(word.split(""));
  for (let k = 0; k < 6 && order.join("") === word; k++) order = rng.shuffle(word.split(""));
  // Scatter the letters on a loose grid so they never overlap.
  const slots = rng.shuffle(Array.from({ length: 12 }, (_, i) => i)).slice(0, order.length);
  const spots = slots.map((s) => ({
    x: 14 + (s % 4) * 24 + rng.range(-5, 5),
    y: 18 + Math.floor(s / 4) * 32 + rng.range(-6, 6),
  }));
  return { word, order, spots };
}

const sorted = (s: string) => s.toLowerCase().split("").sort().join("");

export function isRealWord(w: string): boolean {
  const word = w.toLowerCase();
  if (word.length === 5) return isValidGuess(word);
  if (word.length === 6) {
    if (!valid6) {
      valid6 = new Set(six);
      for (let i = 0; i < VALID6.length; i += 6) valid6.add(VALID6.slice(i, i + 6));
    }
    return valid6.has(word);
  }
  return false;
}

export type Verdict = "ok" | "letters" | "word";

/** "letters": doesn't use exactly the shown letters; "word": right letters but not a word we know. */
export function judge(puzzle: Puzzle, guess: string): Verdict {
  const g = guess.trim().toLowerCase();
  if (sorted(g) !== sorted(puzzle.word)) return "letters";
  if (g === puzzle.word || isRealWord(g)) return "ok";
  return "word";
}

export const CLEAN_BONUS = -8;
export const AGAIN_COST = 10;
export const REVEAL_COST = 30;
export const FIRST_COST = 15;

export const scoreOf = (again: number, revealed: boolean, first: boolean) =>
  again || revealed || first ? again * AGAIN_COST + (revealed ? REVEAL_COST : 0) + (first ? FIRST_COST : 0) : CLEAN_BONUS;
