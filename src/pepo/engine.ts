// Pepo: an original frog-pond shedding game. Match the colour or the symbol
// of the top card, shout "Pepo!" when you're down to one card, and be first to
// empty your hand. Three ways to play:
// - Classic: can't play? Draw one card; play it if it fits.
// - Extreme: no draw pile to pick from: you fire the Lily Cannon, and it spits
//   out anywhere from nothing to a pile of cards.
// - No Mercy: a 168-card deck full of nasty cards. Draw cards stack (equal or
//   higher), you draw one card at a time until you can play, 0 passes every
//   hand on, 7 swaps hands, and anyone holding 25 cards is knocked out.
import { BasePlayer } from "@/games/net";
import { MatchStats, MatchAward, trackMatch, matchAwards } from "./awards";

export const COLORS = ["lily", "lotus", "sun", "dusk"] as const;
export type Color = (typeof COLORS)[number];
export type Kind =
  | number
  | "hop"
  | "swirl"
  | "plus2"
  | "splash"
  | "wild"
  | "wild4"
  // No Mercy only
  | "plus4"
  | "dump"
  | "hopall"
  | "wildswirl4"
  | "wild6"
  | "wild10"
  | "roulette";

export type Mode = "classic" | "extreme" | "nomercy";
export const MODES: Mode[] = ["extreme", "nomercy", "classic"];

export interface Card {
  id: number;
  color: Color | null;
  kind: Kind;
}

const BOOST_ORDER: Kind[] = ["hop", "hopall", "swirl", "plus2", "plus4", "dump", "splash", "wild", "roulette", "wild4", "wildswirl4", "wild6", "wild10"];

/** How a hand is shown: colour by colour (Lily, Lotus, Sun, Dusk), numbers low
 *  to high with that colour's boosts at the end, and the Pepes last of all. */
export function sortHand(hand: Card[]): Card[] {
  const rank = (c: Card) => {
    const col = c.color === null ? COLORS.length : COLORS.indexOf(c.color);
    const within = typeof c.kind === "number" ? c.kind : 20 + BOOST_ORDER.indexOf(c.kind);
    return col * 100 + within;
  };
  return [...hand].sort((a, b) => rank(a) - rank(b) || a.id - b.id);
}

export const HAND = 7;
export const MAX_PLAYERS = 6;
export const GOALS = [0, 200, 500];
/** No Mercy: holding this many cards knocks you out. */
export const MERCY = 25;
/** How many cards one shot of the Lily Cannon fires, with how likely each is. */
export const CANNON: [number, number][] = [
  [0, 0.42],
  [1, 0.22],
  [2, 0.14],
  [3, 0.1],
  [4, 0.07],
  [5, 0.03],
  [6, 0.02],
];

/** How many cards a draw card makes the next player take. */
export const DRAW_VALUE: Partial<Record<string, number>> = { plus2: 2, plus4: 4, wild4: 4, wildswirl4: 4, wild6: 6, wild10: 10 };
export const drawValue = (c: Card) => DRAW_VALUE[String(c.kind)] ?? 0;

export interface Player extends BasePlayer {
  /** Only your own hand is sent to you; others are empty with `count` set. */
  hand: Card[];
  count: number;
  score: number;
  /** Shouted "Pepo!" in time for their last card. */
  called: boolean;
  /** Knocked out this round by the Mercy rule. */
  out: boolean;
}

export type Phase = "lobby" | "playing" | "roundEnd" | "over";

export interface LogEntry {
  id: number;
  text: string;
}

export interface GameState {
  phase: Phase;
  players: Player[];
  mode: Mode;
  /** Points to win; 0 = a single round. */
  goal: number;
  round: number;
  dealer: number;
  /** Public details of a No Mercy play. Never send the contents of a moving hand. */
  transfer?: { seq: number; by: string } & (
    | { kind: "swap"; target: string }
    | { kind: "pass" }
    | { kind: "dump"; count: number }
  );
  draw: Card[];
  deckLeft: number;
  discard: Card[];
  /** The colour to match (a wild sets it). */
  color: Color;
  turn: string | null;
  dir: 1 | -1;
  /** Classic/Extreme: drew (or fired) this turn and may now play or pass. No Mercy: dug up a card that fits and must play it. */
  drew: boolean;
  /** No Mercy: cards waiting for the player to move, from stacked draw cards, and the smallest draw card that may go on top. */
  stack: {
    total: number;
    min: number;
    /** Players who emptied their hands on this stack, in play order. */
    finishers?: string[];
  } | null;
  /** No Mercy: a Pepe Roulette hit `victim`; they pick a colour, then turn cards over one at a time until it shows. */
  roulette: { victim: string; color: Color | null; flipped: number } | null;
  /** Someone went down to one card without shouting Pepo; anyone can catch them until the next move. */
  exposed: string | null;
  /** Splash resolves in one move. Send every target's count, never the cards. */
  shot: { by: string; n: number; seq: number; targets?: { by: string; n: number }[] } | null;
  /** The last cards someone took by hand (No Mercy), for a small flash. */
  took: {
    by: string;
    n: number;
    seq: number;
    /** Public even after the final draw clears roulette. Keep the card itself private. */
    roulette?: { target: Color; flipped: number; hit: boolean };
  } | null;
  roundWinner: string | null;
  winner: string | null;
  /** Host-only value of No Mercy hands recycled during this round. */
  knockoutPoints?: number;
  log: LogEntry[];
  logSeq: number;
  /** Only the host keeps running totals. Guests receive the finished awards. */
  stats?: MatchStats;
  awards?: MatchAward[];
}

export type Action =
  | { type: "config"; mode?: Mode; goal?: number }
  | { type: "start" }
  | { type: "play"; id: number; color?: Color; target?: string; dumpCall?: boolean }
  | { type: "draw" }
  | { type: "pass" }
  | { type: "roulette"; color: Color }
  | { type: "pepo" }
  | { type: "catch"; who: string }
  | { type: "next" }
  | { type: "rematch" };

export const newGame = (): GameState => ({
  phase: "lobby",
  players: [],
  mode: "extreme",
  goal: 200,
  round: 0,
  dealer: 0,
  draw: [],
  deckLeft: 0,
  discard: [],
  color: "lily",
  turn: null,
  dir: 1,
  drew: false,
  stack: null,
  roulette: null,
  exposed: null,
  shot: null,
  took: null,
  roundWinner: null,
  winner: null,
  log: [],
  logSeq: 0,
});

// ---------------------------------------------------------------- cards

export const COLOR_NAME: Record<Color, string> = { lily: "Lily", lotus: "Lotus", sun: "Sun", dusk: "Dusk" };

export const KIND_NAME: Record<Exclude<Kind, number>, string> = {
  hop: "Hop",
  swirl: "Swirl",
  plus2: "+2",
  splash: "Splash",
  wild: "Pepe",
  wild4: "Pepe +4",
  plus4: "+4",
  dump: "Dump All",
  hopall: "Hop All",
  wildswirl4: "Pepe Swirl +4",
  wild6: "Pepe +6",
  wild10: "Pepe +10",
  roulette: "Pepe Roulette",
};

/** Only Extreme replaces fixed draws with independently rolled cannon shots. */
export function cannonShots(c: Card, mode: Mode): 0 | 1 | 2 {
  if (mode !== "extreme") return 0;
  return c.kind === "plus2" ? 1 : c.kind === "wild4" ? 2 : 0;
}

export function cardName(c: Card, mode: Mode): string {
  const col = c.color ? `${COLOR_NAME[c.color]} ` : "";
  if (typeof c.kind === "number") return `${col}${c.kind}`;
  const shots = cannonShots(c, mode);
  if (shots) return `${col || "Pepe "}+? (${shots} cannon shot${shots === 1 ? "" : "s"})`;
  return col + KIND_NAME[c.kind];
}

/** Points a card is worth to the round's winner when it's left in someone's hand. */
export const points = (c: Card) => (typeof c.kind === "number" ? c.kind : c.color === null ? 50 : 20);
const handPoints = (hand: Card[]) => hand.reduce((sum, card) => sum + points(card), 0);

export function fullDeck(mode: Mode): Card[] {
  const cards: Omit<Card, "id">[] = [];
  const add = (n: number, c: Omit<Card, "id">) => {
    for (let i = 0; i < n; i++) cards.push(c);
  };
  if (mode === "nomercy") {
    // 37 per colour + 20 Pepes = 168
    for (const color of COLORS) {
      for (let n = 0; n <= 9; n++) add(2, { color, kind: n });
      add(3, { color, kind: "hop" });
      add(4, { color, kind: "swirl" });
      add(3, { color, kind: "plus2" });
      add(2, { color, kind: "plus4" });
      add(3, { color, kind: "dump" });
      add(2, { color, kind: "hopall" });
    }
    add(8, { color: null, kind: "wildswirl4" });
    add(4, { color: null, kind: "wild6" });
    add(4, { color: null, kind: "wild10" });
    add(4, { color: null, kind: "roulette" });
  } else {
    for (const color of COLORS) {
      add(1, { color, kind: 0 });
      for (let n = 1; n <= 9; n++) add(2, { color, kind: n });
      for (const k of ["hop", "swirl", "plus2"] as const) add(2, { color, kind: k });
      if (mode === "extreme") add(1, { color, kind: "splash" });
    }
    add(4, { color: null, kind: "wild" });
    add(4, { color: null, kind: "wild4" });
  }
  return cards.map((c, id) => ({ ...c, id }));
}

export function shuffle<T>(a: T[], rnd = Math.random): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export const top = (s: GameState): Card | undefined => s.discard[s.discard.length - 1];

/** Can this card go on the pile right now? */
export function canPlay(s: GameState, c: Card): boolean {
  if (s.roulette) return false;
  if (s.stack) return drawValue(c) >= s.stack.min;
  if (c.color === null) return true;
  const t = top(s);
  return c.color === s.color || (!!t && t.kind === c.kind);
}

/** When the regular two-card call is unavailable, offer a specific legal dump. */
export function dumpToOne(s: GameState, hand: Card[]) {
  if (s.mode !== "nomercy" || hand.length <= 2) return;
  return hand.find((card, i) => card.kind === "dump" && (!s.drew || i === hand.length - 1)
    && canPlay(s, card) && hand.filter(c => c.color !== card.color).length === 1);
}

// ---------------------------------------------------------------- helpers

export const playerName = (s: GameState, id: string | null) => s.players.find((p) => p.id === id)?.name ?? "?";
const find = (s: GameState, id: string) => s.players.find((p) => p.id === id)!;
const patch = (s: GameState, id: string, f: (p: Player) => Player): GameState => ({
  ...s,
  players: s.players.map((p) => (p.id === id ? f(p) : p)),
});
const log = (s: GameState, text: string): GameState => ({
  ...s,
  logSeq: s.logSeq + 1,
  log: [...s.log, { id: s.logSeq + 1, text }].slice(-40),
});
export const active = (s: GameState) => s.players.filter((p) => !p.out);

/** The seat `steps` places after `id` in the current direction, skipping knocked-out players. */
export function seatAfter(s: GameState, id: string, steps = 1): string {
  const n = s.players.length;
  let i = s.players.findIndex((p) => p.id === id);
  if (i < 0 || active(s).length === 0) return id;
  for (let k = 0; k < steps; k++) {
    do i = (((i + s.dir) % n) + n) % n;
    while (s.players[i].out);
  }
  return s.players[i].id;
}

/** Takes `n` cards off the draw pile for `pid`, reshuffling the discards (minus the top) when it runs out. */
function take(s: GameState, pid: string, n: number): [GameState, Card[]] {
  let draw = s.draw;
  let discard = s.discard;
  const got: Card[] = [];
  for (let i = 0; i < n; i++) {
    if (!draw.length) {
      if (discard.length <= 1) break;
      draw = shuffle(discard.slice(0, -1));
      discard = discard.slice(-1);
      s = log(s, "The pond ran dry — the played cards are shuffled back in.");
    }
    got.push(draw[draw.length - 1]);
    draw = draw.slice(0, -1);
  }
  s = { ...s, draw, discard, deckLeft: draw.length };
  s = patch(s, pid, (p) => ({ ...p, hand: [...p.hand, ...got], count: p.hand.length + got.length, called: false }));
  return [s, got];
}

/** One shot of the Lily Cannon: a random number of cards. */
export function cannonShot(rnd = Math.random): number {
  let r = rnd();
  for (const [n, p] of CANNON) {
    if (r < p) return n;
    r -= p;
  }
  return 0;
}

function fire(s: GameState, pid: string, shots: number, rnd = Math.random): GameState {
  const rolls = Array.from({ length: shots }, () => cannonShot(rnd));
  const [next, cards] = take(s, pid, rolls.reduce((a, b) => a + b, 0));
  const total = cards.length;
  // A wild +? fires twice. A depleted pond can shorten either shot.
  let left = total;
  const targets = rolls.map((roll) => {
    const n = Math.min(roll, left);
    left -= n;
    return { by: pid, n };
  });
  const seq = (s.shot?.seq ?? 0) + 1;
  const name = playerName(s, pid);
  return log(
    { ...next, shot: { by: pid, n: total, seq, targets } },
    total === 0 ? `💨 The Lily Cannon puffs at ${name}… nothing! Phew.` : `💥 The Lily Cannon blasts ${total} card${total === 1 ? "" : "s"} at ${name}!`,
  );
}

function punish(s: GameState, pid: string, card: Card): GameState {
  const shots = cannonShots(card, s.mode);
  if (shots) return fire(s, pid, shots);
  const n = drawValue(card);
  const [next] = take(s, pid, n);
  return log(next, `${playerName(s, pid)} draws ${n}.`);
}

function nextTurn(s: GameState, steps = 1): GameState {
  return { ...s, turn: seatAfter(s, s.turn!, steps), drew: false };
}

const tookFlash = (s: GameState, pid: string, n: number): GameState => ({ ...s, took: { by: pid, n, seq: (s.took?.seq ?? 0) + 1 } });

/**
 * No Mercy: anyone holding 25 or more cards is out for the round. Their cards
 * go to the bottom of the draw pile. Ends the round when one player is left.
 */
function mercy(s: GameState): GameState {
  if (s.mode !== "nomercy" || s.phase !== "playing") return s;
  for (const p of s.players) {
    if (p.out || p.hand.length < MERCY) continue;
    const turnWasTheirs = s.turn === p.id;
    const after = turnWasTheirs ? seatAfter(s, p.id) : s.turn;
    const knockoutPoints = (s.knockoutPoints ?? 0) + handPoints(p.hand);
    s = patch(s, p.id, (x) => ({ ...x, out: true, hand: [], count: 0, called: false }));
    s = { ...s, knockoutPoints, draw: [...shuffle(p.hand), ...s.draw], deckLeft: s.draw.length + p.hand.length };
    s = log(s, `💀 ${p.name} hits ${p.hand.length} cards — knocked out by the Mercy rule!`);
    if (s.roulette?.victim === p.id) s = { ...s, roulette: null };
    if (turnWasTheirs) s = { ...s, turn: after, drew: false };
    if (s.exposed === p.id) s = { ...s, exposed: null };
  }
  const left = active(s);
  if (left.length === 1) return endRound(s, left[0].id, true);
  return s;
}

// ---------------------------------------------------------------- dealing

function deal(s: GameState, dealer: number): GameState {
  let draw = shuffle(fullDeck(s.mode));
  const players = s.players.map((p) => {
    const hand = draw.slice(0, HAND);
    draw = draw.slice(HAND);
    return { ...p, hand, count: HAND, called: false, out: false };
  });
  // Turn over a number card to start the pile.
  let first = draw.findIndex((c) => typeof c.kind === "number");
  if (first < 0) first = 0;
  const start = draw[first];
  draw = [...draw.slice(0, first), ...draw.slice(first + 1)];
  const next: GameState = {
    ...s,
    phase: "playing",
    players,
    round: s.round + 1,
    dealer,
    transfer: undefined,
    draw,
    deckLeft: draw.length,
    discard: [start],
    color: start.color ?? "lily",
    dir: 1,
    drew: false,
    stack: null,
    roulette: null,
    exposed: null,
    shot: null,
    took: null,
    roundWinner: null,
    winner: null,
    knockoutPoints: undefined,
    turn: players[(dealer + 1) % players.length].id,
  };
  return log(next, `Round ${next.round}. ${cardName(start, s.mode)} starts the pile.`);
}

function startGame(s: GameState): GameState {
  const players = s.players.map((p) => ({ ...p, score: 0 }));
  return deal({ ...s, players, round: 0, log: [] }, Math.floor(Math.random() * players.length));
}

export function addPlayer(s: GameState, p: { id: string; name: string; bot: boolean }): GameState {
  if (s.phase !== "lobby") throw new Error("The game has already started.");
  if (s.players.length >= MAX_PLAYERS) throw new Error("The table is full.");
  if (s.players.some((x) => x.id === p.id)) return s;
  return { ...s, players: [...s.players, { ...p, online: true, hand: [], count: 0, score: 0, called: false, out: false }] };
}

export function removePlayer(s: GameState, id: string): GameState {
  if (s.phase !== "lobby") throw new Error("Can only remove players in the lobby.");
  return { ...s, players: s.players.filter((p) => p.id !== id) };
}

// ---------------------------------------------------------------- playing

function endRound(s: GameState, winner: string, lastStanding = false): GameState {
  const gain = active(s)
    .filter((p) => p.id !== winner)
    .reduce((sum, p) => sum + handPoints(p.hand), s.knockoutPoints ?? 0);
  let next = patch(s, winner, (p) => ({ ...p, score: p.score + gain }));
  next = { ...next, turn: null, drew: false, exposed: null, stack: null, roulette: null, roundWinner: winner };
  const w = find(next, winner);
  next = log(next, lastStanding ? `🐸 ${w.name} is the last frog standing and scores ${gain}!` : `🐸 ${w.name} is out of cards and scores ${gain}!`);
  if (s.goal === 0 || w.score >= s.goal) return log({ ...next, phase: "over", winner }, `${w.name} wins the game! 👑`);
  return { ...next, phase: "roundEnd" };
}

/** No Mercy 0: every hand moves on to the next player in the direction of play. */
function passHands(s: GameState): GameState {
  const hands = new Map<string, Card[]>();
  for (const p of active(s)) hands.set(seatAfter(s, p.id), p.hand);
  s = { ...s, players: s.players.map((p) => (p.out ? p : { ...p, hand: hands.get(p.id)!, count: hands.get(p.id)!.length, called: false })) };
  return log(s, "🔄 Every hand moves on to the next frog!");
}

function play(s: GameState, pid: string, action: Extract<Action, { type: "play" }>): GameState {
  const { id, color: chosen, target, dumpCall } = action;
  const me = find(s, pid);
  const card = me.hand.find((c) => c.id === id);
  if (!card) throw new Error("You don't have that card.");
  if (!canPlay(s, card)) {
    if (s.stack) throw new Error(`Stack a draw card of +${s.stack.min} or more, or take the ${s.stack.total} cards.`);
    throw new Error(`That doesn't match — play a ${COLOR_NAME[s.color]} card or a ${cardName(top(s)!, s.mode).replace(/^\w+ /, "")}.`);
  }
  const needsColor = card.color === null && card.kind !== "roulette";
  if (needsColor && (!chosen || !COLORS.includes(chosen))) throw new Error("Pick a colour for your Pepe.");
  const mercyMode = s.mode === "nomercy";
  const swaps = mercyMode && card.kind === 7 && active(s).length > 1 && me.hand.length > 1;
  if (swaps) {
    const t = s.players.find((p) => p.id === target);
    if (!t || t.out || t.id === pid) throw new Error("Pick who to swap hands with.");
  }

  let hand = me.hand.filter((c) => c.id !== id);
  // Dump All: the rest of your cards in that colour go too (under the Dump card).
  const dumped = mercyMode && card.kind === "dump" ? hand.filter((c) => c.color === card.color) : [];
  if (dumped.length) hand = hand.filter((c) => c.color !== card.color);
  if (dumpCall && (!mercyMode || card.kind !== "dump" || hand.length !== 1)) {
    throw new Error("Dump All must leave exactly one card to call PEPO.");
  }
  // A final 0 or 7 ends the round before any hands move. Dump All still resolves.
  const event = { by: pid, seq: s.logSeq + 1 };
  let transfer: GameState["transfer"];
  if (swaps) transfer = { ...event, kind: "swap", target: target! };
  if (mercyMode && card.kind === 0 && hand.length) transfer = { ...event, kind: "pass" };
  if (mercyMode && card.kind === "dump") transfer = { ...event, kind: "dump", count: dumped.length + 1 };
  let next = patch(s, pid, (p) => ({ ...p, hand, count: hand.length, called: hand.length === 1 ? p.called : false }));
  next = {
    ...next,
    transfer,
    discard: [...next.discard, ...dumped, card],
    color: card.color ?? chosen ?? next.color,
    exposed: null,
    drew: false,
  };
  next = log(next, `${me.name} plays ${cardName(card, s.mode)}${needsColor ? ` and picks ${COLOR_NAME[chosen!]}` : ""}.`);
  if (dumped.length) next = log(next, `🗑️ …and dumps ${dumped.length} more ${COLOR_NAME[card.color!]} card${dumped.length === 1 ? "" : "s"}!`);

  // Even a final draw card can be countered in No Mercy.
  const dv = mercyMode ? drawValue(card) : 0;
  if (hand.length === 0 && !dv) return endRound(next, pid);
  // Resolve both on the host before a catch window or guest snapshot is created.
  if (dumpCall) next = applyMove(next, pid, { type: "pepo" });
  else if (hand.length === 1 && !me.called) next = { ...next, exposed: pid };

  const two = active(next).length === 2;

  if (mercyMode) {
    if (card.kind === "wildswirl4") {
      next = log({ ...next, dir: (next.dir * -1) as 1 | -1 }, "The pond swirls the other way.");
    }
    if (dv) {
      const total = (s.stack?.total ?? 0) + dv;
      const stack = { ...s.stack, total, min: dv };
      if (hand.length === 0) stack.finishers = [...(stack.finishers ?? []), pid];
      next = { ...next, stack };
      next = log(next, `${playerName(next, seatAfter(next, pid))} faces ${total} cards — stack or take them!`);
      return nextTurn(next);
    }
    switch (card.kind) {
      case "hop":
        next = log(next, `${playerName(next, seatAfter(next, pid))} is hopped over.`);
        return nextTurn(next, 2);
      case "hopall":
        return log({ ...next, drew: false }, `Everyone is hopped over — ${me.name} goes again!`);
      case "swirl":
        next = log({ ...next, dir: (next.dir * -1) as 1 | -1 }, "The pond swirls the other way.");
        return two ? nextTurn(next, 2) : nextTurn(next);
      case "roulette": {
        const victim = seatAfter(next, pid);
        next = log(next, `🎰 ${playerName(next, victim)} must pick a colour and turn cards over until it shows!`);
        return { ...next, roulette: { victim, color: null, flipped: 0 }, turn: victim, drew: false };
      }
      case 0:
        return mercy(nextTurn(passHands(next)));
      case 7: {
        if (!swaps) return nextTurn(next);
        const t = find(next, target!);
        const mine = find(next, pid).hand;
        next = patch(next, pid, (p) => ({ ...p, hand: t.hand, count: t.hand.length, called: false }));
        next = patch(next, t.id, (p) => ({ ...p, hand: mine, count: mine.length, called: false }));
        next = log(next, `🔁 ${me.name} swaps hands with ${t.name}!`);
        return mercy(nextTurn(next));
      }
      default:
        return nextTurn(next);
    }
  }

  switch (card.kind) {
    case "hop":
      next = log(next, `${playerName(next, seatAfter(next, pid))} is hopped over.`);
      return nextTurn(next, 2);
    case "swirl":
      next = { ...next, dir: (next.dir * -1) as 1 | -1 };
      next = log(next, "The pond swirls the other way.");
      return two ? nextTurn(next, 2) : nextTurn(next);
    case "plus2":
    case "wild4": {
      const victim = seatAfter(next, pid);
      next = punish(next, victim, card);
      return nextTurn(next, 2);
    }
    case "splash": {
      const targets = [];
      for (const p of next.players) {
        if (p.id === pid) continue;
        next = fire(next, p.id, 1);
        targets.push({ by: p.id, n: next.shot!.n });
      }
      next = { ...next, shot: { ...next.shot!, targets } };
      return nextTurn(next);
    }
    default:
      return nextTurn(next);
  }
}

/** No Mercy "draw": take the stacked cards, flip one card for the roulette, or dig one card for a match. */
function mercyDraw(s: GameState, pid: string): GameState {
  const name = playerName(s, pid);
  if (s.roulette) {
    const want = s.roulette.color;
    if (!want) throw new Error("Pick a colour first.");
    const [next, got] = take(s, pid, 1);
    const flipped = s.roulette.flipped + got.length;
    let after = tookFlash(next, pid, got.length);
    if (!got.length) {
      after = log(after, `The pond is empty — ${name} stops turning cards over.`);
      return mercy(nextTurn({ ...after, roulette: null, color: want }));
    }
    const hit = got[0].color === want;
    after = { ...after, took: { ...after.took!, roulette: { target: want, flipped, hit } } };
    if (hit) {
      after = log(
        { ...after, roulette: null, color: want },
        `🎰 ${name} hits ${COLOR_NAME[want]} after ${flipped} card${flipped === 1 ? "" : "s"}.`,
      );
      return mercy(nextTurn(after));
    }
    return mercy({ ...after, roulette: { ...s.roulette, flipped } });
  }
  if (s.stack) {
    const [next, got] = take(s, pid, s.stack.total);
    const after = log(tookFlash({ ...next, stack: null }, pid, got.length), `😵 ${name} takes ${got.length} card${got.length === 1 ? "" : "s"}.`);
    const settled = mercy(nextTurn(after));
    if (settled.phase !== "playing") return settled;
    // A counter can send the stack back to someone who had no cards left.
    const winner = s.stack.finishers?.find((id) => {
      const p = find(settled, id);
      return !p.out && p.hand.length === 0;
    });
    return winner ? endRound(settled, winner) : settled;
  }
  if (s.drew) throw new Error("You found a card that fits — play it!");
  if (find(s, pid).hand.some((c) => canPlay(s, c))) throw new Error("You have a card that fits — play it.");
  const [next, got] = take(s, pid, 1);
  let after = tookFlash(next, pid, got.length);
  if (!got.length) return nextTurn(log(after, `The pond is empty — ${name} passes.`));
  if (canPlay(after, got[0])) after = { ...after, drew: true };
  return mercy(after);
}

function applyMove(s: GameState, pid: string, a: Action): GameState {
  switch (a.type) {
    case "config": {
      if (s.phase !== "lobby") throw new Error("Already started.");
      let next = s;
      if (a.mode !== undefined) {
        if (!MODES.includes(a.mode)) throw new Error("Unknown mode.");
        next = { ...next, mode: a.mode };
      }
      if (a.goal !== undefined) {
        if (!GOALS.includes(a.goal)) throw new Error("Unknown goal.");
        next = { ...next, goal: a.goal };
      }
      return next;
    }
    case "start":
      if (s.phase !== "lobby") throw new Error("Already started.");
      if (s.players.length < 2) throw new Error("Need at least 2 players.");
      return startGame(s);
    case "rematch":
      if (s.phase !== "over") throw new Error("The game isn't over yet.");
      return startGame(s);
    case "next":
      if (s.phase !== "roundEnd") return s;
      return deal(s, (s.dealer + 1) % s.players.length);
    case "pepo": {
      if (s.phase !== "playing") throw new Error("Not now.");
      const me = find(s, pid);
      if (me.out) throw new Error("You're out this round.");
      if (me.hand.length > 2) throw new Error("You can only shout Pepo with two cards or fewer.");
      if (me.called) return s;
      const next = patch(s, pid, (p) => ({ ...p, called: true }));
      return log({ ...next, exposed: s.exposed === pid ? null : s.exposed }, `📣 ${me.name}: PEPO!`);
    }
    case "catch": {
      if (s.phase !== "playing" || s.exposed !== a.who) throw new Error("Too late — nobody to catch.");
      if (a.who === pid) throw new Error("You can't catch yourself — shout Pepo!");
      const next = log({ ...s, exposed: null }, `🚨 ${playerName(s, pid)} caught ${playerName(s, a.who)} without a Pepo!`);
      const [after] = take(next, a.who, 2);
      return mercy(log(after, `${playerName(s, a.who)} draws 2.`));
    }
    case "roulette": {
      if (s.phase !== "playing" || !s.roulette || s.roulette.victim !== pid) throw new Error("Not now.");
      if (s.roulette.color) throw new Error("You already picked a colour.");
      if (!COLORS.includes(a.color)) throw new Error("Unknown colour.");
      return log({ ...s, exposed: null, roulette: { ...s.roulette, color: a.color } }, `${playerName(s, pid)} hopes for ${COLOR_NAME[a.color]}…`);
    }
    case "play":
    case "draw":
    case "pass": {
      if (s.phase !== "playing" || s.turn !== pid) throw new Error("It's not your turn.");
      // A skip can give the same player the next move. Drawing still closes the catch window.
      const cleared = s.exposed ? { ...s, exposed: null } : s;
      if (s.mode === "nomercy") {
        if (a.type === "pass") throw new Error(s.drew ? "You found a card that fits — play it!" : "No passing in No Mercy — draw until you can play.");
        if (a.type === "draw") return mercyDraw(cleared, pid);
        if (s.roulette) throw new Error("Turn cards over until your colour shows.");
        if (s.drew) {
          const hand = find(s, pid).hand;
          if (hand[hand.length - 1]?.id !== a.id) throw new Error("Play the card you just found.");
        }
        const next = play(cleared, pid, a);
        // A 0 or 7 can replace the one-card hand before the move finishes.
        return next.exposed && find(next, next.exposed).count !== 1 ? { ...next, exposed: null } : next;
      }
      if (a.type === "play") return play(cleared, pid, a);
      if (a.type === "pass") {
        if (!s.drew) throw new Error(s.mode === "extreme" ? "Fire the cannon first." : "Draw a card first.");
        return nextTurn(log(cleared, `${playerName(s, pid)} passes.`));
      }
      if (s.drew) throw new Error("You already drew this turn — play or pass.");
      if (s.mode === "extreme") {
        let next = fire(cleared, pid, 1);
        const me = find(next, pid);
        if (next.shot!.n === 0 || !me.hand.some((c) => canPlay(next, c))) return nextTurn(next);
        next = { ...next, drew: true };
        return next;
      }
      const [next, got] = take(cleared, pid, 1);
      const after = log(next, `${playerName(s, pid)} draws a card.`);
      if (!got.length || !canPlay(after, got[0])) return nextTurn(after);
      return { ...after, drew: true };
    }
  }
}

export function apply(s: GameState, pid: string, a: Action): GameState {
  const next = applyMove(s, pid, a);
  return trackMatch(s, next, pid, a, HAND);
}

/** Everyone sees their own hand; for the others only how many cards they hold. */
export function viewFor(s: GameState, pid: string): GameState {
  return {
    ...s,
    stats: undefined,
    knockoutPoints: undefined,
    awards: s.phase === "over" ? matchAwards(s) : undefined,
    draw: [],
    deckLeft: s.draw.length,
    players: s.players.map((p) => (p.id === pid ? p : { ...p, hand: [], count: p.hand.length })),
  };
}

export const toMove = (s: GameState): string | null => (s.phase === "playing" ? s.turn : null);
