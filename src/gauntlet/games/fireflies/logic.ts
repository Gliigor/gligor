import { createRng } from "../../kit";

export const COLS = 3;
export const ROWS = 3;
export const CELLS = COLS * ROWS;
/** Steps shown in each round; the sequence grows Simon-style, each round replays the previous one plus new steps. */
export const ROUND_LENGTHS = [3, 4, 5, 6] as const;
export const ROUNDS = ROUND_LENGTHS.length;
export const SEQUENCE_LENGTH = ROUND_LENGTHS[ROUNDS - 1];
export const MAX_MISTAKES = 3;
/** No firefly lights more than this often in one sequence, so the pattern stays spread over the grid. */
export const MAX_REPEATS = 2;

/** Playback timing (ms). Same for reduced motion: only the animation style changes. */
export const LEAD_IN_MS = 700;
export const LIT_MS = 550;
export const GAP_MS = 250;
export const ROUND_PAUSE_MS = 650;
export const MISTAKE_PAUSE_MS = 1100;

export const rowOf = (i: number) => Math.floor(i / COLS);
export const colOf = (i: number) => i % COLS;

/**
 * The seeded firefly sequence for a puzzle. The same seed always gives the same sequence.
 * Consecutive steps never repeat the same firefly (a repeat would be easy to miss
 * visually), and no firefly appears more than MAX_REPEATS times. Construction always
 * succeeds: at most 2 cells are ever excluded out of 9.
 */
export function generateSequence(seed: string): number[] {
  const rng = createRng(`fireflies:${seed}`);
  const seq: number[] = [];
  const used = new Array(CELLS).fill(0);
  while (seq.length < SEQUENCE_LENGTH) {
    const prev = seq[seq.length - 1];
    const options = Array.from({ length: CELLS }, (_, i) => i).filter((i) => i !== prev && used[i] < MAX_REPEATS);
    const cell = rng.pick(options);
    seq.push(cell);
    used[cell]++;
  }
  return seq;
}

/** The steps the player must watch and repeat in a round. */
export const roundSteps = (sequence: readonly number[], round: number): number[] =>
  sequence.slice(0, ROUND_LENGTHS[Math.min(round, ROUNDS - 1)]);

export interface PlayState {
  round: number;
  /** How many steps of the current round the player has already repeated. */
  step: number;
  mistakes: number;
}

export type PressOutcome = "step" | "round" | "won" | "mistake" | "lost";

export const initialState = (): PlayState => ({ round: 0, step: 0, mistakes: 0 });

/**
 * Applies one tap. A correct tap advances; finishing a round moves to the next (or wins
 * after the last). A wrong tap costs a mistake and restarts the round (it is replayed);
 * the third mistake loses.
 */
export function press(sequence: readonly number[], state: PlayState, cell: number): { state: PlayState; outcome: PressOutcome } {
  const steps = roundSteps(sequence, state.round);
  if (steps[state.step] !== cell) {
    const mistakes = state.mistakes + 1;
    return { state: { ...state, step: 0, mistakes }, outcome: mistakes >= MAX_MISTAKES ? "lost" : "mistake" };
  }
  const step = state.step + 1;
  if (step < steps.length) return { state: { ...state, step }, outcome: "step" };
  if (state.round + 1 >= ROUNDS) return { state: { ...state, step }, outcome: "won" };
  return { state: { ...state, round: state.round + 1, step: 0 }, outcome: "round" };
}

const TOTAL_STEPS = ROUND_LENGTHS.reduce((a, b) => a + b, 0);

/** Fraction of all taps in the game done so far (0..1). */
export function progress(state: PlayState): number {
  const before = ROUND_LENGTHS.slice(0, state.round).reduce((a, b) => a + b, 0);
  return Math.min(1, (before + state.step) / TOTAL_STEPS);
}

/** How long playback of a round takes, lead-in included. */
export const playbackMs = (length: number) => LEAD_IN_MS + length * LIT_MS + (length - 1) * GAP_MS;

/** Moves the keyboard cursor, clamped to the grid. */
export function moveCursor(cell: number, dr: number, dc: number): number {
  const r = Math.min(ROWS - 1, Math.max(0, rowOf(cell) + dr));
  const c = Math.min(COLS - 1, Math.max(0, colOf(cell) + dc));
  return r * COLS + c;
}
