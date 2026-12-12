import { createRng } from "./rng";
import { TARGET_SECONDS_MAX, TARGET_SECONDS_MIN } from "./contract";

/** Target amount of puzzle time in one run (the real run lands around 5-10 minutes). */
export const RUN_BUDGET_SECONDS = 360;
export const MIN_ROUNDS = 5;
export const MAX_ROUNDS = 12;

export interface PlanGame {
  id: string;
  targetSeconds: number;
}

const clampTarget = (s: number) => Math.min(TARGET_SECONDS_MAX, Math.max(TARGET_SECONDS_MIN, s || 45));

/**
 * The sequence of game ids for a race code. Deterministic for the same code and
 * the same set of games: every registered game appears once before any repeats,
 * the same game never comes twice in a row (when there are two or more), and the
 * run stops once the target times add up to the budget.
 */
export function buildPlan(code: string, games: PlanGame[]): string[] {
  if (games.length === 0) return [];
  const sorted = [...games].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const rng = createRng(`plan:${code}`);
  const plan: string[] = [];
  let total = 0;
  const done = () => plan.length >= MAX_ROUNDS || (plan.length >= MIN_ROUNDS && total >= RUN_BUDGET_SECONDS);
  while (!done()) {
    const deck = rng.shuffle(sorted);
    if (deck.length > 1 && deck[0].id === plan[plan.length - 1]) [deck[0], deck[1]] = [deck[1], deck[0]];
    for (const g of deck) {
      if (done()) break;
      plan.push(g.id);
      total += clampTarget(g.targetSeconds);
    }
  }
  return plan;
}

/** Seed handed to the game in round `index`. */
export const roundSeed = (code: string, index: number, id: string) => `${code}:${index}:${id}`;

/** Short fingerprint of a plan, so results from different plans aren't compared. */
export function planKey(plan: string[]): string {
  return plan.join(".");
}
