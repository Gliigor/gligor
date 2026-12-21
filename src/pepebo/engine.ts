// Pepebo — a frog-themed stockpile racing card game (Spite & Malice family).
// Pure functions, no React. The host runs this; guests get a view where
// everything they shouldn't see is replaced by HIDDEN.
//
// Rules:
// - The deck has the numbers 1–12 twelve times, plus 18 wild Pepe cards.
// - Everyone gets a face-down stock pile; only its top card is visible.
//   First to play their whole stock pile wins.
// - In the middle are 4 build piles, each built up in order from 1 to 12.
//   A finished pile (12) is cleared away. Pepes count as any number, but a
//   Pepe can't go on top of another Pepe.
// - On your turn, fill your hand to 5 cards, then play as many cards as you
//   like onto the build piles: from your hand, the top of your stock pile, or
//   the top of one of your 4 discard piles.
// - Play all 5 hand cards and you draw 5 more and carry on.
// - End your turn by discarding one hand card onto one of your discard piles.
// - If the deck runs dry and a whole round passes with nobody able to move,
//   the smallest stock pile wins.
// - Every turn has a 45 second clock. When it runs out, a hand card is
//   discarded for you and the turn moves on.
// - Moves get a chess-style mark for everyone to see: a combo onto the stock
//   card is great (!) or brilliant (!!); playing over your own stock card or
//   ending the turn while it fits is a blunder (??); handing the next player
//   their stock card is a mistake (?); throwing a Pepe away is dubious (?!).

import { BasePlayer } from "@/games/net";

export const WILD = 0;
export const HIDDEN = -1;
export const TOP = 12;
export const HAND_SIZE = 5;
export const PILES = 4;
export const MAX_PLAYERS = 4;
export const STOCK_SIZES = [10, 20, 30];
export const TURN_SECONDS = 45;
/** Turn clock options for the lobby, in seconds; 0 = no clock. */
export const TIMER_OPTIONS = [0, 30, 45, 60, 90];

export interface Player extends BasePlayer {
  /** Stock pile, top card last. */
  stock: number[];
  hand: number[];
  /** Discard piles, top card last. */
  discards: number[][];
}

export type Phase = "lobby" | "playing" | "over";

export interface LogEntry {
  id: number;
  text: string;
}

export type MarkKind = "brilliant" | "great" | "dubious" | "mistake" | "blunder" | "timeout";

export const MARK_SYMBOL: Record<MarkKind, string> = {
  brilliant: "!!",
  great: "!",
  dubious: "?!",
  mistake: "?",
  blunder: "??",
  timeout: "⏰",
};

/** A chess-style verdict on the last notable move, shown to the whole table. */
export interface Mark {
  id: number;
  by: string;
  kind: MarkKind;
  text: string;
  /** Where to show the badge: over a build pile, or over the player's seat. */
  at: { build: number } | { seat: string };
}

/** Already played on a public build pile. Never store the player's hand or the source index. */
export interface Play {
  card: number;
  value: number; // What the card represented, even if a wild completed a pile.
  from: Source["from"];
  to: number;
}

export interface GameState {
  phase: Phase;
  players: Player[];
  turn: string | null;
  /** Build piles; the pile's value is its length, the next card needed is length + 1. */
  builds: number[][];
  draw: number[];
  /** Cards from finished build piles, reshuffled into the draw pile when it runs out. */
  done: number[];
  stockSize: number;
  /** Seconds per turn; 0 means no turn clock. Older saved states may lack it: read with turnSeconds(). */
  timer?: number;
  winner: string | null;
  /** Turns in a row in which nobody could play or discard anything. */
  idle: number;
  /** Last card played onto a build pile, for highlighting. */
  last: { by: string; to: number } | null;
  log: LogEntry[];
  logSeq: number;
  /** Host clock (ms) when the current turn started; the turn clock counts from here. */
  turnAt: number | null;
  /** Remaining time at the host when this view was sent. Guest clocks may differ. */
  turnRemainingMs?: number;
  /** Cards played this turn from hand or discards since the last stock card. */
  combo: number;
  turnPlays: Play[];
  bestCombo: { by: string; plays: Play[] } | null;
  mark: Mark | null;
  markSeq: number;
}

export type Source = { from: "hand"; i: number } | { from: "stock" } | { from: "discard"; i: number };

export type Action =
  | { type: "config"; stock?: number; timer?: number }
  | { type: "start" }
  | ({ type: "play"; to: number } & Source)
  | { type: "discard"; i: number; to: number }
  | { type: "pass" }
  | { type: "timeout" }
  | { type: "rematch" };

export const newGame = (): GameState => ({
  phase: "lobby",
  players: [],
  turn: null,
  builds: [[], [], [], []],
  draw: [],
  done: [],
  stockSize: 20,
  timer: TURN_SECONDS,
  winner: null,
  idle: 0,
  last: null,
  log: [],
  logSeq: 0,
  turnAt: null,
  combo: 0,
  turnPlays: [],
  bestCombo: null,
  mark: null,
  markSeq: 0,
});

/** Seconds per turn for this table; 0 = no clock. */
export const turnSeconds = (s: Pick<GameState, "timer">) => s.timer ?? TURN_SECONDS;

export const cardName = (c: number) => (c === WILD ? "a Pepe" : `a ${c}`);
export const top = (pile: number[]): number | undefined => pile[pile.length - 1];
export const needs = (s: GameState) => s.builds.map((b) => b.length + 1);
/** Can `card` go on a build pile that needs `need` and has `onTop` as its top card? A Pepe can't go on a Pepe. */
export const fits = (card: number, need: number, onTop?: number) => (card === WILD ? onTop !== WILD : card === need);
export const tops = (s: GameState) => s.builds.map((b) => top(b));
export const playerName = (s: GameState, id: string | null) => s.players.find((p) => p.id === id)?.name ?? "?";

function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function freshDeck(): number[] {
  const deck: number[] = [];
  for (let n = 1; n <= TOP; n++) for (let k = 0; k < 12; k++) deck.push(n);
  for (let k = 0; k < 18; k++) deck.push(WILD);
  return shuffle(deck);
}

function log(s: GameState, text: string): GameState {
  const entry = { id: s.logSeq + 1, text };
  return { ...s, logSeq: entry.id, log: [...s.log, entry].slice(-40) };
}

function mark(s: GameState, by: string, kind: MarkKind, text: string, at: Mark["at"]): GameState {
  const id = s.markSeq + 1;
  const next = { ...s, markSeq: id, mark: { id, by, kind, text, at } };
  return kind === "timeout" ? next : log(next, `${MARK_SYMBOL[kind]} ${playerName(s, by)}: ${text}`);
}

const patch = (s: GameState, id: string, f: (p: Player) => Player): GameState => ({
  ...s,
  players: s.players.map((p) => (p.id === id ? f(p) : p)),
});

/** Fill a player's hand up to 5, reshuffling finished piles into the draw pile if needed. */
function refill(s: GameState, id: string): GameState {
  let draw = s.draw;
  let done = s.done;
  const hand = [...s.players.find((p) => p.id === id)!.hand];
  while (hand.length < HAND_SIZE) {
    if (draw.length === 0) {
      if (done.length === 0) break;
      draw = shuffle(done);
      done = [];
    }
    hand.push(draw[draw.length - 1]);
    draw = draw.slice(0, -1);
  }
  hand.sort((a, b) => (a || 99) - (b || 99)); // numbers low to high, Pepes last
  return patch({ ...s, draw, done }, id, (p) => ({ ...p, hand }));
}

function deal(s: GameState): GameState {
  let deck = freshDeck();
  const players = s.players.map((p) => {
    const stock = deck.slice(0, s.stockSize);
    deck = deck.slice(s.stockSize);
    return { ...p, stock, hand: [], discards: [[], [], [], []] };
  });
  const starter = players[Math.floor(Math.random() * players.length)].id;
  const next: GameState = {
    ...s,
    players,
    builds: [[], [], [], []],
    draw: deck,
    done: [],
    phase: "playing",
    turn: starter,
    winner: null,
    idle: 0,
    last: null,
    log: [],
    turnAt: Date.now(),
    combo: 0,
    turnPlays: [],
    bestCombo: null,
    mark: null,
  };
  return refill(log(next, `${playerName(next, starter)} starts.`), starter);
}

export function addPlayer(s: GameState, p: { id: string; name: string; bot: boolean }): GameState {
  if (s.phase !== "lobby") throw new Error("The game has already started.");
  if (s.players.length >= MAX_PLAYERS) throw new Error("The table is full.");
  if (s.players.some((x) => x.id === p.id)) return s;
  return { ...s, players: [...s.players, { ...p, online: true, stock: [], hand: [], discards: [[], [], [], []] }] };
}

export function removePlayer(s: GameState, id: string): GameState {
  if (s.phase !== "lobby") throw new Error("Can only remove players in the lobby.");
  return { ...s, players: s.players.filter((p) => p.id !== id) };
}

function endTurn(s: GameState, pid: string): GameState {
  const i = s.players.findIndex((p) => p.id === pid);
  const next = s.players[(i + 1) % s.players.length].id;
  return refill({ ...s, turn: next, turnAt: Date.now(), combo: 0, turnPlays: [] }, next);
}

/** The next player in turn order after `pid`. */
export const nextPlayer = (s: GameState, pid: string) => {
  const i = s.players.findIndex((p) => p.id === pid);
  return s.players[(i + 1) % s.players.length];
};

/** Build piles the player's stock card could go on right now. */
export function stockTargets(s: GameState, pid: string): number[] {
  const me = s.players.find((p) => p.id === pid);
  const card = me && top(me.stock);
  if (card === undefined || card === HIDDEN) return [];
  return s.builds.map((b, i) => (fits(card, b.length + 1, top(b)) ? i : -1)).filter((i) => i >= 0);
}

/**
 * A sensible discard: keep Pepes, stack equal numbers, otherwise keep each
 * discard pile going down so the lower cards stay on top.
 */
export function pickDiscard(hand: number[], discards: number[][]): { i: number; to: number } {
  let pick = { i: 0, to: 0, score: -Infinity };
  hand.forEach((card, i) => {
    discards.forEach((pile, to) => {
      const t = top(pile);
      let score = card === WILD ? -100 : card / 10; // rather throw high cards, never a Pepe
      if (t === undefined) score += 3;
      else if (t === card) score += 5;
      else if (t === card + 1) score += 4;
      else if (t === WILD) score -= 2;
      else if (t > card) score += 2 - (t - card) / 12;
      else score -= (card - t) / 4; // buries a lower card we'd need first
      if (score > pick.score) pick = { i, to, score };
    });
  });
  return { i: pick.i, to: pick.to };
}

export function apply(s: GameState, pid: string, a: Action): GameState {
  switch (a.type) {
    case "config": {
      if (s.phase !== "lobby") throw new Error("Already started.");
      let next = s;
      if (a.stock !== undefined) {
        if (!STOCK_SIZES.includes(a.stock)) throw new Error("Unknown game length.");
        next = { ...next, stockSize: a.stock };
      }
      if (a.timer !== undefined) {
        if (!TIMER_OPTIONS.includes(a.timer)) throw new Error("Unknown turn timer.");
        next = { ...next, timer: a.timer };
      }
      return next;
    }
    case "start": {
      if (s.phase !== "lobby") throw new Error("Already started.");
      if (s.players.length < 2) throw new Error("Need at least 2 players.");
      return deal(s);
    }
    case "rematch": {
      if (s.phase !== "over") throw new Error("The game isn't over yet.");
      return deal(s);
    }
    case "play": {
      if (s.phase !== "playing" || s.turn !== pid) throw new Error("It's not your turn.");
      const me = s.players.find((p) => p.id === pid)!;
      const build = s.builds[a.to];
      if (!build) throw new Error("No such pile.");
      const src = a.from === "hand" ? me.hand : a.from === "stock" ? me.stock : me.discards[a.i];
      const card = a.from === "hand" ? src?.[a.i] : src && top(src);
      if (card === undefined) throw new Error("There's no card there.");
      const need = build.length + 1;
      if (card === WILD && top(build) === WILD) throw new Error("A Pepe can't go on another Pepe.");
      if (!fits(card, need, top(build))) throw new Error(`That pile needs ${cardName(need)}.`);
      const verdict = judgePlay(s, pid, a, card);

      let next = patch(s, pid, (p) => {
        if (a.from === "hand") return { ...p, hand: p.hand.filter((_, i) => i !== a.i) };
        if (a.from === "stock") return { ...p, stock: p.stock.slice(0, -1) };
        return { ...p, discards: p.discards.map((d, i) => (i === a.i ? d.slice(0, -1) : d)) };
      });
      const pile = [...build, card];
      const finished = pile.length === TOP;
      const turnPlays = [...(s.turnPlays ?? []), { card, value: need, from: a.from, to: a.to }];
      // Use the same setup as the move marks. A stock play closes a chain and
      // starts the next one. Prefer the most recent finish when lengths tie.
      const length = s.combo + 1;
      const record = a.from === "stock" && length > 1 && length <= turnPlays.length &&
        length >= (s.bestCombo?.plays.length ?? 0);
      next = {
        ...next,
        builds: next.builds.map((b, i) => (i === a.to ? (finished ? [] : pile) : b)),
        done: finished ? [...next.done, ...pile] : next.done,
        idle: 0,
        last: { by: pid, to: a.to },
        combo: a.from === "stock" ? 0 : length,
        turnPlays,
        bestCombo: record ? { by: pid, plays: turnPlays.slice(-length) } : s.bestCombo,
      };
      if (verdict) next = mark(next, pid, verdict.kind, verdict.text, { build: a.to });
      if (a.from === "stock") next = log(next, `${me.name} played ${cardName(need)} from their stock pile.`);
      if (finished) next = log(next, `${me.name} finished a pile.`);

      const after = next.players.find((p) => p.id === pid)!;
      if (after.stock.length === 0) {
        return log({ ...next, phase: "over", winner: pid, turn: null }, `${me.name} wins the game! 👑`);
      }
      if (a.from === "hand" && after.hand.length === 0) {
        next = refill(log(next, `${me.name} played their whole hand and draws again.`), pid);
      }
      return next;
    }
    case "discard": {
      if (s.phase !== "playing" || s.turn !== pid) throw new Error("It's not your turn.");
      const me = s.players.find((p) => p.id === pid)!;
      const card = me.hand[a.i];
      if (card === undefined || !me.discards[a.to]) throw new Error("You can only discard a card from your hand.");
      const verdict = judgeDiscard(s, pid, a.i, a.to);
      let next = patch(s, pid, (p) => ({
        ...p,
        hand: p.hand.filter((_, i) => i !== a.i),
        discards: p.discards.map((d, i) => (i === a.to ? [...d, card] : d)),
      }));
      if (verdict) next = mark(next, pid, verdict.kind, verdict.text, { seat: pid });
      return endTurn({ ...next, idle: 0 }, pid);
    }
    case "pass": {
      if (s.phase !== "playing" || s.turn !== pid) throw new Error("It's not your turn.");
      if (s.players.find((p) => p.id === pid)!.hand.length > 0) throw new Error("Discard a card to end your turn.");
      // The deck has run dry. If a whole round goes by with nobody able to do anything, call it.
      const idle = s.idle + 1;
      if (idle >= s.players.length) {
        const leader = [...s.players].sort((x, y) => x.stock.length - y.stock.length)[0];
        return log(
          { ...s, phase: "over", winner: leader.id, turn: null, idle },
          `Nobody can move. ${leader.name} has the smallest stock pile and wins! 👑`,
        );
      }
      return endTurn({ ...s, idle }, pid);
    }
    case "timeout": {
      if (s.phase !== "playing" || s.turn !== pid) throw new Error("It's not your turn.");
      const me = s.players.find((p) => p.id === pid)!;
      let next = log(s, `⏰ ${me.name} ran out of time.`);
      next = mark(next, pid, "timeout", "Out of time", { seat: pid });
      if (me.hand.length === 0) {
        const idle = s.idle + 1;
        if (idle >= s.players.length) return apply({ ...next, idle: idle - 1 }, pid, { type: "pass" });
        return endTurn({ ...next, idle }, pid);
      }
      const d = pickDiscard(me.hand, me.discards);
      const card = me.hand[d.i];
      next = patch(next, pid, (p) => ({
        ...p,
        hand: p.hand.filter((_, i) => i !== d.i),
        discards: p.discards.map((pile, i) => (i === d.to ? [...pile, card] : pile)),
      }));
      return endTurn({ ...next, idle: 0 }, pid);
    }
  }
}

// ------------------------------------------------------------------ move marks

type Verdict = { kind: MarkKind; text: string } | null;

/** Judges a play onto a build pile, looking at the table just before it. */
export function judgePlay(s: GameState, pid: string, a: Source & { to: number }, card: number): Verdict {
  const me = s.players.find((p) => p.id === pid)!;
  const stock = top(me.stock);
  if (a.from === "stock") {
    if (me.stock.length === 1) return { kind: "brilliant", text: "Last stock card!" };
    if (s.combo >= 3) return { kind: "brilliant", text: `${s.combo}-card combo onto the stock card` };
    if (s.combo >= 1) return { kind: "great", text: s.combo === 1 ? "Set up the stock card" : "Combo onto the stock card" };
    return null;
  }
  // Played over your own stock card: it fit right there.
  const build = s.builds[a.to];
  const stockFitsHere = stock !== undefined && fits(stock, build.length + 1, top(build));
  if (stockFitsHere && (stock !== WILD || card === WILD)) {
    return { kind: "blunder", text: a.from === "hand" ? "The stock card fit there!" : "Played a discard over the stock card" };
  }
  // Raised a pile to exactly the next player's stock card.
  const rival = nextPlayer(s, pid);
  const theirs = rival.id !== pid ? top(rival.stock) : undefined;
  if (theirs !== undefined && theirs !== WILD && theirs === build.length + 2 && build.length + 1 < TOP) {
    const alreadyOpen = s.builds.some((b) => b.length + 1 === theirs);
    const helpsMe = stock === theirs;
    if (!alreadyOpen && !helpsMe) return { kind: "mistake", text: `Handed ${rival.name} their stock card` };
  }
  return null;
}

/** Judges ending the turn with a discard. */
export function judgeDiscard(s: GameState, pid: string, handIndex: number, to: number): Verdict {
  const me = s.players.find((p) => p.id === pid)!;
  if (stockTargets(s, pid).length > 0) return { kind: "blunder", text: "Ended the turn with a playable stock card" };
  const card = me.hand[handIndex];
  if (card === WILD && me.hand.some((c) => c !== WILD)) return { kind: "dubious", text: "Threw a Pepe away" };
  const t = top(me.discards[to]);
  const better = me.discards.some((d) => d.length === 0 || (top(d) !== WILD && top(d)! >= card));
  if (card !== WILD && t !== undefined && t !== WILD && t < card && better) {
    return { kind: "dubious", text: `Buried a ${t} under a ${card}` };
  }
  return null;
}

/** What a player may see: their own hand, and only the top card of every stock pile. */
export function viewFor(s: GameState, pid: string, now = Date.now()): GameState {
  const duration = turnSeconds(s) * 1000;
  const ticking = s.phase === "playing" && s.turnAt != null && duration > 0;
  const hide = (cards: number[]) => cards.map(() => HIDDEN);
  return {
    ...s,
    turnRemainingMs: ticking ? Math.max(0, Math.min(duration, s.turnAt + duration - now)) : undefined,
    draw: hide(s.draw),
    done: hide(s.done),
    players: s.players.map((p) => ({
      ...p,
      hand: p.id === pid ? p.hand : hide(p.hand),
      stock: p.stock.map((c, i) => (i === p.stock.length - 1 ? c : HIDDEN)),
    })),
  };
}
