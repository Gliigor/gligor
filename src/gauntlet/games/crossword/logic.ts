import { createRng } from "../../kit";

/**
 * Hand-made 4×4 mini crosswords: every row and every column is a word, and no
 * word appears twice in a grid. Clues are our own. The seed picks the puzzle.
 */
export const SIZE = 4;

export interface Clue {
  /** Grid number shown in the corner of the first cell. */
  num: number;
  dir: "across" | "down";
  /** Row (across) or column (down). */
  line: number;
  answer: string;
  text: string;
}

export interface Puzzle {
  /** Row strings, upper-case. */
  rows: string[];
  clues: Clue[];
}

type Raw = { rows: string; across: string[]; down: string[] };

// rows "ABCD EFGH …"; across clues top to bottom, down clues left to right.
const RAW: Raw[] = [
  {
    rows: "rest over site else",
    across: ["Take a breather", "Finished and done", "Where a web address takes you", "Otherwise"],
    down: ["Thorny garden bloom", "Wicked", "Tennis match parts", "Oak or willow"],
  },
  {
    rows: "show none open west",
    across: ["TV programme", "Not a single one", "Not shut", "Where the sun sets"],
    down: ["Winter flakes", "Optimistic wish", "Single units", "Left, past tense"],
  },
  {
    rows: "from lane area test",
    across: ["Word before the sender's name on a gift tag", "Narrow country road", "Length times width", "Exam"],
    down: ["Like a pancake", "Barely cooked, like some steaks", "Units", "What a butcher sells"],
  },
  {
    rows: "that hire idea near",
    across: ["Not this", "Take on new staff", "Lightbulb moment", "Close by"],
    down: ["Slender", "Go into hiding", "Region", "Rip"],
  },
  {
    rows: "cost anti stem hope",
    across: ["Price", "Against", "Flower stalk", "Wishful feeling"],
    down: ["Notes and coins", "Upon", "Single stair", "What a clock tells"],
  },
  {
    rows: "show tune ages rest",
    across: ["Display", "Melody", "A very long time", "Nap"],
    down: ["Twinkler in the night sky", "Enormous", "Snake eyes on two dice", "Opposite of east"],
  },
  {
    rows: "able clay tune sees",
    across: ["Capable", "Potter's material", "Adjust, as a guitar", "Spots"],
    down: ["Parts of a play", "Colour of a clear sky", "Bowling alley strip", "What you blink"],
  },
  {
    rows: "game oral less fake",
    across: ["Chess or checkers", "Spoken, not written", "Fewer", "Not real"],
    down: ["Sport with clubs and holes", "Zone", "Masquerade wear", "Other"],
  },
  {
    rows: "tell idea eggs rest",
    across: ["Narrate", "Notion", "Omelette must-haves", "Remainder"],
    down: ["Wedding cake layer", "Border", "A frog's jumping parts", "Final"],
  },
  {
    rows: "then hide urge seed",
    across: ["After that", "Animal skin", "Strong desire", "Sunflower ___"],
    down: ["Therefore", "Rent out", "Knife's sharp side", "Require"],
  },
  {
    rows: "time acid long knee",
    across: ["Hours and minutes", "Lemon juice is one", "Not short", "Leg joint"],
    down: ["Chat", "App symbol on a phone", "Belonging to me", "Slight advantage"],
  },
  {
    rows: "seen have uses tent",
    across: ["Spotted", "Own", "Purposes", "Camping shelter"],
    down: ["Closed", "Comfort", "Level", "Bird's home"],
  },
];

/** Grid numbers for a full 4×4: 1–4 across the top row, then 5–7 down the left side. */
const ACROSS_NUM = [1, 5, 6, 7];
const DOWN_NUM = [1, 2, 3, 4];

export function buildPuzzle(raw: Raw): Puzzle {
  const rows = raw.rows.split(" ").map((r) => r.toUpperCase());
  const cols = Array.from({ length: SIZE }, (_, c) => rows.map((r) => r[c]).join(""));
  const clues: Clue[] = [
    ...rows.map((answer, i) => ({ num: ACROSS_NUM[i], dir: "across" as const, line: i, answer, text: raw.across[i] })),
    ...cols.map((answer, i) => ({ num: DOWN_NUM[i], dir: "down" as const, line: i, answer, text: raw.down[i] })),
  ];
  return { rows, clues };
}

export const PUZZLES: Puzzle[] = RAW.map(buildPuzzle);

export const pickPuzzle = (seed: string): Puzzle => createRng(`crossword:${seed}`).pick(PUZZLES);

export const cellNumber = (i: number): number | null => {
  const r = Math.floor(i / SIZE);
  const c = i % SIZE;
  if (r === 0) return c + 1;
  if (c === 0) return ACROSS_NUM[r];
  return null;
};

/** The solution letter for cell i. */
export const answerAt = (p: Puzzle, i: number) => p.rows[Math.floor(i / SIZE)][i % SIZE];

/** The clue covering cell i in a direction. */
export const clueAt = (p: Puzzle, i: number, dir: "across" | "down") =>
  p.clues.find((c) => c.dir === dir && c.line === (dir === "across" ? Math.floor(i / SIZE) : i % SIZE))!;

/** Cells of a clue, in order. */
export const cellsOf = (c: Clue): number[] =>
  Array.from({ length: SIZE }, (_, k) => (c.dir === "across" ? c.line * SIZE + k : k * SIZE + c.line));

export const isSolved = (p: Puzzle, letters: string[]) => letters.every((l, i) => l === answerAt(p, i));
export const isFull = (letters: string[]) => letters.every((l) => l !== "");

/** Seconds off for a clean solve; with hints you only pay for the hints. */
export const CLEAN_BONUS = -20;
export const CHECK_COST = 30;
export const REVEAL_COST = 8;
export const scoreOf = (checks: number, reveals: number) =>
  checks || reveals ? checks * CHECK_COST + reveals * REVEAL_COST : CLEAN_BONUS;
