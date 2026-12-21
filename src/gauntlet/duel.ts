import { adjOf, codeOf, RUN_COUNT, type Split } from "./race";
import { createRng } from "./rng";

// The Cloudflare relay reserves four uppercase letters for a room. A fresh
// suffix in the topic separates invitations, even if the room matches.
export const newDuelId = () => codeOf(Math.floor(Math.random() * RUN_COUNT)) + Math.random().toString(36).slice(2, 12).padEnd(10, "0");
export const validDuelId = (id: string) => /^[A-Z]{4}[a-z0-9]{10}$/.test(id);

export function duelPlan(id: string, first: string, second: string, ids: string[]) {
  const choices = ids.filter((p) => p !== first && p !== second).sort();
  return [first, second, createRng(id).pick(choices)];
}

export const adjusted = (s: Split) => s.ms + adjOf(s);

function winner(mine: Split, theirs: Split) {
  if (mine.outcome !== "solved") return theirs.outcome === "solved" ? -1 : 0;
  if (theirs.outcome !== "solved") return 1;
  return Math.sign(adjusted(theirs) - adjusted(mine));
}

export function duelScore(mine: Split[], theirs: Split[]) {
  const rounds = mine.slice(0, theirs.length).map((s, i) => winner(s, theirs[i]));
  const you = rounds.filter((r) => r > 0).length;
  const friend = rounds.filter((r) => r < 0).length;
  return { rounds, you, friend, over: rounds.length >= 3 || (rounds.length === 2 && you !== friend) };
}

export interface Pick {
  host: boolean;
  pick: string;
  opponent?: string;
  splits: Split[];
}

export interface Duel extends Pick {
  name: string;
  opponentName?: string;
  opponentPick?: string;
  rival: Split[];
  startedAt?: number;
}

/** Keep answers, hints and the other player's results off the wire. */
export function publicPick(d: Duel): Pick {
  const { host, pick, opponent, splits } = d;
  return { host, pick, opponent, splits: splits.map(({ id, outcome, ms, adj }) => ({ id, outcome, ms, adj })) };
}

export function validScores(splits: Split[], plan: string[]) {
  return Array.isArray(splits) && splits.length <= 3 && splits.every((s, i) =>
    s?.id === plan[i] && ["solved", "failed", "skipped"].includes(s.outcome) &&
    Number.isSafeInteger(s.ms) && s.ms >= 0 && Number.isInteger(s.adj) && s.adj! >= -120000 && s.adj! <= 300000);
}

const key = (id: string) => `gauntlet:duel:${id}`;
export function loadDuel(id: string): Duel | null {
  try { return JSON.parse(localStorage.getItem(key(id)) || "null"); }
  catch { return null; }
}
export function saveDuel(id: string, duel: Duel) {
  try { localStorage.setItem(key(id), JSON.stringify(duel)); }
  catch { /* In private mode keep playing in memory. */ }
}
