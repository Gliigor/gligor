// Pepe Roll — a five-dice scorecard game (the classic "Yacht" family of dice
// games) with frogs. Pure functions, no React. The host runs this; nothing is
// hidden, so every player sees every die and every scorecard.
//
// Rules:
// - 13 rounds. On your turn roll five dice up to three times. Between rolls
//   tap dice to keep them; the rest are rolled again.
// - After your rolls you must fill one empty box on your scorecard, even with 0.
// - Upper boxes (Ones … Sixes) score the sum of that number. 63 or more in the
//   upper boxes earns a 35-point bonus.
// - Lower boxes: Three of a kind and Four of a kind score all five dice; Full
//   house 25; Small run (4 in a row) 30; Big run (5 in a row) 40; PEPE! (five
//   of a kind) 50; Free choice scores all five dice.
// - Another five of a kind after scoring 50 for PEPE! earns a 100-point bonus
//   and works as a joker: fill its upper box if that is empty, otherwise any
//   lower box for full points, otherwise any upper box for 0.
// - Most points after 13 rounds wins.

import { BasePlayer } from "@/games/net";

export const MAX_PLAYERS = 6;
export const MAX_ROLLS = 3;
export const UPPER_BONUS_AT = 63;
export const UPPER_BONUS = 35;
export const PEPE_BONUS = 100;

export const CATS = ["ones", "twos", "threes", "fours", "fives", "sixes", "three", "four", "full", "small", "large", "pepe", "chance"] as const;
export type Cat = (typeof CATS)[number];
export const UPPER: Cat[] = ["ones", "twos", "threes", "fours", "fives", "sixes"];
export const LOWER: Cat[] = ["three", "four", "full", "small", "large", "pepe", "chance"];

export const CAT_NAME: Record<Cat, string> = {
  ones: "Ones",
  twos: "Twos",
  threes: "Threes",
  fours: "Fours",
  fives: "Fives",
  sixes: "Sixes",
  three: "Three of a kind",
  four: "Four of a kind",
  full: "Full house",
  small: "Small run",
  large: "Big run",
  pepe: "PEPE!",
  chance: "Free choice",
};

export const CAT_HINT: Record<Cat, string> = {
  ones: "Add up the 1s",
  twos: "Add up the 2s",
  threes: "Add up the 3s",
  fours: "Add up the 4s",
  fives: "Add up the 5s",
  sixes: "Add up the 6s",
  three: "3 the same: all dice",
  four: "4 the same: all dice",
  full: "3 + 2 the same: 25",
  small: "4 in a row: 30",
  large: "5 in a row: 40",
  pepe: "5 the same: 50",
  chance: "Anything: all dice",
};

export type Phase = "lobby" | "playing" | "over";

export interface Player extends BasePlayer {
  /** Points per box; null while empty. */
  card: Partial<Record<Cat, number>>;
  /** Extra five-of-a-kind bonuses earned (100 each). */
  pepes: number;
}

export interface LogEntry {
  id: number;
  text: string;
}

export interface GameState {
  phase: Phase;
  players: Player[];
  /** Whose turn it is. */
  turn: string | null;
  /** 1–13. */
  round: number;
  /** The five dice, 1–6, or 0 before the first roll of a turn. */
  dice: number[];
  held: boolean[];
  /** Rolls used this turn (0–3). */
  rolls: number;
  /** Goes up on every roll, with the dice that were rolled, so both screens can show them tumble. */
  roll: { seq: number; rolled: boolean[] };
  /** The last box someone filled, for the screens to show. */
  scored: { seq: number; who: string; cat: Cat; points: number; bonus: boolean } | null;
  /** Who started the last game, so a rematch moves it on. */
  opener: number;
  winners: string[];
  log: LogEntry[];
  logSeq: number;
}

export type Action =
  | { type: "start" }
  | { type: "roll" }
  | { type: "hold"; i: number }
  | { type: "score"; cat: Cat }
  | { type: "rematch" };

export const newGame = (): GameState => ({
  phase: "lobby",
  players: [],
  turn: null,
  round: 0,
  dice: [0, 0, 0, 0, 0],
  held: [false, false, false, false, false],
  rolls: 0,
  roll: { seq: 0, rolled: [false, false, false, false, false] },
  scored: null,
  opener: -1,
  winners: [],
  log: [],
  logSeq: 0,
});

// ------------------------------------------------------------------ scoring

const sum = (d: number[]) => d.reduce((a, b) => a + b, 0);
export const counts = (d: number[]) => {
  const c = [0, 0, 0, 0, 0, 0, 0];
  for (const x of d) c[x]++;
  return c;
};
const hasRun = (d: number[], len: number) => {
  const c = counts(d);
  let run = 0;
  for (let f = 1; f <= 6; f++) {
    run = c[f] ? run + 1 : 0;
    if (run >= len) return true;
  }
  return false;
};
export const isPepe = (d: number[]) => d[0] > 0 && d.every((x) => x === d[0]);

/** What a box would score for these dice, plain rules (no joker). */
export function scoreFor(d: number[], cat: Cat): number {
  if (d.some((x) => x < 1)) return 0;
  const c = counts(d);
  const upper = UPPER.indexOf(cat);
  if (upper >= 0) return c[upper + 1] * (upper + 1);
  switch (cat) {
    case "three":
      return c.some((n) => n >= 3) ? sum(d) : 0;
    case "four":
      return c.some((n) => n >= 4) ? sum(d) : 0;
    case "full": {
      const set = c.filter((n) => n > 0).sort();
      return set.length === 2 && set[0] === 2 && set[1] === 3 ? 25 : 0;
    }
    case "small":
      return hasRun(d, 4) ? 30 : 0;
    case "large":
      return hasRun(d, 5) ? 40 : 0;
    case "pepe":
      return isPepe(d) ? 50 : 0;
    case "chance":
      return sum(d);
  }
  return 0;
}

const JOKER_FIXED: Partial<Record<Cat, number>> = { full: 25, small: 30, large: 40 };

/**
 * The boxes this player may fill with these dice, and what each scores.
 * Applies the joker rule for a second five of a kind.
 */
export function options(p: Player, d: number[]): Partial<Record<Cat, number>> {
  const open = CATS.filter((c) => p.card[c] === undefined);
  const out: Partial<Record<Cat, number>> = {};
  if (isPepe(d) && p.card.pepe !== undefined) {
    const upper = UPPER[d[0] - 1];
    if (p.card[upper] === undefined) {
      out[upper] = scoreFor(d, upper);
      return out;
    }
    const lower = open.filter((c) => LOWER.includes(c));
    if (lower.length) {
      for (const c of lower) out[c] = JOKER_FIXED[c] ?? scoreFor(d, c);
      return out;
    }
    for (const c of open) out[c] = 0;
    return out;
  }
  for (const c of open) out[c] = scoreFor(d, c);
  return out;
}

export const upperTotal = (p: Player) => UPPER.reduce((a, c) => a + (p.card[c] ?? 0), 0);
export const upperBonus = (p: Player) => (upperTotal(p) >= UPPER_BONUS_AT ? UPPER_BONUS : 0);
export const lowerTotal = (p: Player) => LOWER.reduce((a, c) => a + (p.card[c] ?? 0), 0);
export const total = (p: Player) => upperTotal(p) + upperBonus(p) + lowerTotal(p) + p.pepes * PEPE_BONUS;
export const filled = (p: Player) => CATS.filter((c) => p.card[c] !== undefined).length;

// ------------------------------------------------------------------ helpers

const rollDie = () => 1 + Math.floor(Math.random() * 6);
export const nameOf = (s: GameState, id: string | null) => s.players.find((p) => p.id === id)?.name ?? "?";

function log(s: GameState, text: string): GameState {
  const id = s.logSeq + 1;
  return { ...s, logSeq: id, log: [...s.log, { id, text }].slice(-30) };
}

function freshTurn(s: GameState, turn: string): GameState {
  return { ...s, turn, dice: [0, 0, 0, 0, 0], held: [false, false, false, false, false], rolls: 0 };
}

function startGame(s: GameState): GameState {
  const opener = (s.opener + 1) % s.players.length;
  const players = s.players.map((p) => ({ ...p, card: {}, pepes: 0 }));
  let next: GameState = {
    ...s,
    phase: "playing",
    players,
    round: 1,
    opener,
    winners: [],
    scored: null,
    log: [],
    logSeq: s.logSeq,
  };
  next = freshTurn(next, players[opener].id);
  return log(next, `Round 1 of 13. ${players[opener].name} rolls first.`);
}

// ------------------------------------------------------------------ the rules

export function addPlayer(s: GameState, p: { id: string; name: string; bot: boolean }): GameState {
  if (s.players.some((x) => x.id === p.id)) return s;
  if (s.phase !== "lobby") throw new Error("The game has already started.");
  if (s.players.length >= MAX_PLAYERS) throw new Error(`Pepe Roll is for up to ${MAX_PLAYERS} players.`);
  return { ...s, players: [...s.players, { ...p, online: true, card: {}, pepes: 0 }] };
}

export function removePlayer(s: GameState, id: string): GameState {
  if (s.phase !== "lobby") throw new Error("Can only remove players in the lobby.");
  return { ...s, players: s.players.filter((p) => p.id !== id) };
}

export function apply(s: GameState, pid: string, a: Action): GameState {
  switch (a.type) {
    case "start":
      if (s.phase !== "lobby") throw new Error("Already started.");
      if (s.players.length < 2) throw new Error("Need at least two players.");
      return startGame(s);
    case "rematch":
      if (s.phase !== "over") throw new Error("The game isn't over yet.");
      return startGame(s);
  }

  if (s.phase !== "playing") throw new Error("The game isn't running.");
  if (s.turn !== pid) throw new Error("It's not your turn.");

  switch (a.type) {
    case "roll": {
      if (s.rolls >= MAX_ROLLS) throw new Error("No rolls left — pick a box.");
      if (s.rolls > 0 && s.held.every(Boolean)) throw new Error("You're keeping all five — pick a box.");
      const rolled = s.held.map((h) => s.rolls === 0 || !h);
      const dice = s.dice.map((d, i) => (rolled[i] ? rollDie() : d));
      return { ...s, dice, rolls: s.rolls + 1, held: s.rolls === 0 ? [false, false, false, false, false] : s.held, roll: { seq: s.roll.seq + 1, rolled } };
    }
    case "hold": {
      if (s.rolls === 0) throw new Error("Roll first.");
      if (s.rolls >= MAX_ROLLS) throw new Error("No rolls left — pick a box.");
      if (!Number.isInteger(a.i) || a.i < 0 || a.i > 4) throw new Error("Unknown die.");
      const held = s.held.slice();
      held[a.i] = !held[a.i];
      return { ...s, held };
    }
    case "score": {
      if (s.rolls === 0) throw new Error("Roll first.");
      const me = s.players.find((p) => p.id === pid)!;
      const opts = options(me, s.dice);
      const points = opts[a.cat];
      if (points === undefined) {
        if (me.card[a.cat] !== undefined) throw new Error("That box is already filled.");
        throw new Error(`With five ${s.dice[0]}s you have to use the ${CAT_NAME[UPPER[s.dice[0] - 1]]} box.`);
      }
      const bonus = isPepe(s.dice) && me.card.pepe === 50;
      const players = s.players.map((p) =>
        p.id === pid ? { ...p, card: { ...p.card, [a.cat]: points }, pepes: p.pepes + (bonus ? 1 : 0) } : p,
      );
      let next: GameState = {
        ...s,
        players,
        // Each score follows a new roll, whose sequence also survives rematches.
        scored: { seq: s.roll.seq, who: pid, cat: a.cat, points, bonus },
      };
      next = log(
        next,
        `${me.name} puts ${points} in ${CAT_NAME[a.cat]}${bonus ? " and gets the +100 PEPE bonus! 🐸🐸" : a.cat === "pepe" && points ? " 🐸" : "."}`,
      );
      const seat = s.players.findIndex((p) => p.id === pid);
      const nextSeat = (seat + 1) % s.players.length;
      if (players.every((p) => filled(p) === CATS.length)) {
        const best = Math.max(...players.map(total));
        const winners = players.filter((p) => total(p) === best).map((p) => p.id);
        next = { ...next, phase: "over", turn: null, winners };
        return log(
          next,
          winners.length > 1
            ? `It's a tie on ${best}: ${winners.map((w) => nameOf(next, w)).join(" & ")}!`
            : `${nameOf(next, winners[0])} wins with ${best}! 👑`,
        );
      }
      if (nextSeat === s.opener) next = log({ ...next, round: s.round + 1 }, `Round ${s.round + 1} of 13.`);
      return freshTurn(next, players[nextSeat].id);
    }
  }
  return s;
}

export const viewFor = (s: GameState) => s;
export const toMove = (s: GameState) => (s.phase === "playing" ? s.turn : null);
