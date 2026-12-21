import type { ComponentType } from "react";

/**
 * The game contract for Pepetle (the Gauntlet in code). Every mini-game lives in its own folder under
 * src/gauntlet/games/<id>/ and default-exports a GameModule from index.ts.
 * See docs/gauntlet/game-contract.md for the full guide.
 */

/** How a single round ended, as reported by the game. */
export interface GameResult {
  /** true when the player solved the puzzle; false when they ran out of tries or gave up. */
  success: boolean;
  /** Optional short note shown on the results screen, e.g. "The word was CRANE". */
  detail?: string;
  /**
   * Seconds to take off (negative, a bonus) or add (positive, a penalty) for how
   * the round went, e.g. -15 for a word in three guesses or +8 per letter revealed.
   * Leave it out for the default: 0 when solved, +FAIL_PENALTY_S when failed.
   */
  adjustSeconds?: number;
}

export interface GameProps {
  /**
   * Deterministic seed for this round. The same seed must always produce the
   * same puzzle, so both racers get identical content. Use createRng(seed)
   * from src/gauntlet/rng.ts; never Math.random() for anything the player sees.
   */
  seed: string;
  /** Call when the round ends. The shell stops scoring before the optional reveal. */
  onComplete: (result: GameResult, revealMs?: number) => void;
  /** Optional: report progress from 0 to 1 (shown to a live opponent). */
  onProgress?: (fraction: number) => void;
  /** true when the player asked for reduced motion: skip flips, shakes and long transitions. */
  reducedMotion: boolean;
}

export interface GameMeta {
  /** Kebab-case id; must equal the folder name and the registry key. */
  id: string;
  /** Display name, e.g. "Mini Wordle". */
  title: string;
  /** One line telling the player what to do, shown above the game. */
  howTo: string;
  /** A single emoji used in progress bars and share text. */
  icon: string;
  /** Typical time for a decent player, in seconds: 30-60 for most games, up to 120 for bigger ones (e.g. a 10x10 nonogram). */
  targetSeconds: number;
}

export interface GameModule {
  meta: GameMeta;
  Component: ComponentType<GameProps>;
}

/** Bounds the shell enforces on targetSeconds (and the contract test checks). */
export const TARGET_SECONDS_MIN = 20;
export const TARGET_SECONDS_MAX = 120;

/** Time added for a failed round, unless the game says otherwise. */
export const FAIL_PENALTY_S = 60;
/** Time added for skipping a round. */
export const SKIP_PENALTY_MS = 90_000;
/** Skipping unlocks this long into a round. */
export const SKIP_AFTER_MS = 45_000;
/** Old flat penalty, used to read results saved before bonuses existed. */
export const PENALTY_MS = 60_000;

/** The time adjustment (ms) a finished round's result asks for. */
export function adjustOf(r: GameResult): number {
  const s = typeof r.adjustSeconds === "number" && Number.isFinite(r.adjustSeconds) ? r.adjustSeconds : r.success ? 0 : FAIL_PENALTY_S;
  return Math.round(Math.max(-120, Math.min(300, s))) * 1000;
}
