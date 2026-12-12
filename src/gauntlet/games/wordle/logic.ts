import { createRng } from "../../rng";
import { ANSWERS, GUESSES } from "./words";

export const WORD_LENGTH = 5;
export const MAX_TRIES = 6;

export type Mark = "hit" | "near" | "miss";

const answers = ANSWERS.split(" ");
let guessSet: Set<string> | null = null;

export const pickAnswer = (seed: string) => createRng(`wordle:${seed}`).pick(answers);

export function isValidGuess(word: string): boolean {
  if (!guessSet) {
    guessSet = new Set(answers);
    for (let i = 0; i < GUESSES.length; i += WORD_LENGTH) guessSet.add(GUESSES.slice(i, i + WORD_LENGTH));
  }
  return guessSet.has(word.toLowerCase());
}

/** Wordle marks, with repeated letters handled the standard way. */
export function score(guess: string, answer: string): Mark[] {
  const g = guess.toLowerCase();
  const a = answer.toLowerCase();
  const marks: Mark[] = Array(WORD_LENGTH).fill("miss");
  const left: Record<string, number> = {};
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (g[i] === a[i]) marks[i] = "hit";
    else left[a[i]] = (left[a[i]] ?? 0) + 1;
  }
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (marks[i] === "hit") continue;
    if (left[g[i]] > 0) {
      marks[i] = "near";
      left[g[i]]--;
    }
  }
  return marks;
}

const RANK: Record<Mark, number> = { miss: 0, near: 1, hit: 2 };

/** Best mark seen per letter, for colouring the on-screen keyboard. */
export function letterMarks(guesses: string[], answer: string): Record<string, Mark> {
  const out: Record<string, Mark> = {};
  for (const g of guesses) {
    score(g, answer).forEach((m, i) => {
      const ch = g[i].toLowerCase();
      if (!out[ch] || RANK[m] > RANK[out[ch]]) out[ch] = m;
    });
  }
  return out;
}
