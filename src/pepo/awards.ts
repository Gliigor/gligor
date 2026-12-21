import type { Action, GameState } from "./engine";

interface Totals {
  inflicted: number;
  drawn: number;
  fewestFlips: number;
  countered: number;
  roundPeak: number;
  comeback: number;
}

export interface MatchStats {
  totals: Record<string, Totals>;
  firstOut?: { id: string; round: number };
  stack: { by: string; cards: number }[];
  rouletteBy?: string;
}

export interface MatchAward {
  title: "Pond King" | "The Betrayer" | "Card Magnet" | "God's Favourite" | "The Wall" | "First Blood" | "Houdini";
  winners: string[];
  detail: string;
}

/** Observe successful moves only. All counters are derived from the host's result. */
export function trackMatch(before: GameState, after: GameState, pid: string, action: Action, handSize: number): GameState {
  if (!after || after === before) return after;
  if (action.type === "start" || action.type === "rematch") {
    const totals = Object.fromEntries(after.players.map(({ id }) => [
      id, { inflicted: 0, drawn: 0, fewestFlips: 0, countered: 0, roundPeak: handSize, comeback: 0 },
    ]));
    return { ...after, stats: { totals, stack: [] } };
  }
  if (!before.stats || !["next", "play", "draw", "catch"].includes(action.type)) return after;

  // Hands can be swapped, passed or emptied on knockout. Those changes aren't draws.
  const totals: Record<string, Totals> = {};
  const stats = { ...before.stats, totals };
  for (const p of after.players) {
    const prev = before.stats.totals[p.id];
    const t = { ...prev, roundPeak: action.type === "next" ? handSize : Math.max(prev.roundPeak, p.count) };
    totals[p.id] = t;
    if (p.out && !stats.firstOut) stats.firstOut = { id: p.id, round: after.round };
    if (p.id === after.roundWinner && p.count === 0 && t.roundPeak > handSize) {
      t.comeback = Math.max(t.comeback, t.roundPeak);
    }
  }

  if (action.type === "play" && after.mode === "nomercy") {
    if (before.stack) totals[pid].countered = Math.max(totals[pid].countered, before.stack.total);
    if (after.stack) stats.stack = [...stats.stack, { by: pid, cards: after.stack.min }];
    if (after.roulette) stats.rouletteBy = pid;
  } else if (action.type === "draw" && after.mode === "nomercy") {
    // The draw flash retains the number taken even when the hand has already
    // been recycled by the Mercy rule.
    const n = after.took?.n ?? 0;
    const t = totals[pid];
    t.drawn += n;
    if (before.stack) {
      // Credit only paid contributions, in order. A stack can come back to its author.
      let left = n;
      for (const { by, cards } of stats.stack) {
        const paid = Math.min(left, cards);
        if (by !== pid) totals[by].inflicted += paid;
        left -= paid;
      }
    }
    if (before.roulette) {
      if (stats.rouletteBy) totals[stats.rouletteBy].inflicted += n;
      if (!after.roulette && n && !after.players.find((p) => p.id === pid)?.out) {
        const flips = before.roulette.flipped + n;
        t.fewestFlips = t.fewestFlips ? Math.min(t.fewestFlips, flips) : flips;
      }
    }
  } else if (action.type !== "next") {
    // Classic penalties, catches and every target of a cannon or Splash.
    after.players.forEach((p, i) => {
      const drawn = Math.max(0, p.count - before.players[i].count);
      totals[p.id].drawn += drawn;
      if (p.id !== pid) totals[pid].inflicted += drawn;
    });
  }
  if (!after.stack) stats.stack = [];
  if (!after.roulette) delete stats.rouletteBy;
  return { ...after, stats };
}

/** No awards for events that never happened. Equal records share the award. */
export function matchAwards(s: GameState): MatchAward[] {
  if (!s.winner || !s.stats) return [];
  const { totals, firstOut } = s.stats;
  const awards: MatchAward[] = [{ title: "Pond King", winners: [s.winner], detail: "Match winner" }];
  const record = (title: MatchAward["title"], key: keyof Totals, describe: (n: number) => string) => {
    const ids = s.players.map((p) => p.id).filter((id) => totals[id][key] > 0);
    if (!ids.length) return;
    const best = key === "fewestFlips" ? Math.min : Math.max;
    const n = best(...ids.map((id) => totals[id][key]));
    awards.push({ title, winners: ids.filter((id) => totals[id][key] === n), detail: describe(n) });
  };
  const cards = (n: number) => n === 1 ? "1 card" : `${n} cards`;
  record("The Betrayer", "inflicted", (n) => `${cards(n)} inflicted`);
  record("Card Magnet", "drawn", (n) => `${cards(n)} drawn`);
  record("God's Favourite", "fewestFlips", (n) => `Roulette in ${n} flip${n === 1 ? "" : "s"}`);
  record("The Wall", "countered", (n) => `Countered a +${n} stack`);
  if (firstOut) awards.push({ title: "First Blood", winners: [firstOut.id], detail: `First out in round ${firstOut.round}` });
  record("Houdini", "comeback", (n) => `Won from ${cards(n)}`);
  return awards;
}
