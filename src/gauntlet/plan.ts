import { createRng } from "./rng";

export interface PlanGame {
  id: string;
  targetSeconds: number;
}

/**
 * The puzzle order for a day's run: every registered game exactly once, in a
 * shuffled order that is the same for everyone with the same code.
 */
export function buildPlan(code: string, games: PlanGame[]): string[] {
  if (games.length === 0) return [];
  const sorted = [...games].map((g) => g.id).sort();
  return createRng(`plan:${code}`).shuffle(sorted);
}

/** Seed handed to the game in round `index`. */
export const roundSeed = (code: string, index: number, id: string) => `${code}:${index}:${id}`;

/** Short fingerprint of a plan, so results from different plans aren't compared. */
export function planKey(plan: string[]): string {
  return plan.join(".");
}
