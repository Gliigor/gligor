// Pepo: an original frog-pond shedding game. Match the colour or the symbol
// of the top card, shout "Pepo!" when you're down to one card, and be first to
// empty your hand. In Extreme mode there's no draw pile to pick from: you fire
// the Lily Cannon, and it spits out anywhere from nothing to a pile of cards.
import { BasePlayer } from "@/games/net";

export const COLORS = ["lily", "lotus", "sun", "dusk"] as const;
export type Color = (typeof COLORS)[number];
export type Kind = number | "hop" | "swirl" | "plus2" | "splash" | "wild" | "wild4";

export interface Card {
  id: number;
  color: Color | null;
  kind: Kind;
}

const BOOST_ORDER: Kind[] = ["hop", "swirl", "plus2", "splash", "wild", "wild4"];

/** How a hand is shown: numbers grouped by colour and ascending, then the boosts
 *  (action cards by colour, then the Pepes), always in the same order. */
export function sortHand(hand: Card[]): Card[] {
  const rank = (c: Card) => {
    const col = c.color === null ? COLORS.length : COLORS.indexOf(c.color);
    if (typeof c.kind === "number") return col * 100 + c.kind;
    const b = BOOST_ORDER.indexOf(c.kind);
    return c.color === null ? 10_000 + b : 1_000 + col * 100 + b;
  };
  return [...hand].sort((a, b) => rank(a) - rank(b) || a.id - b.id);
}

export const HAND = 7;
export const MAX_PLAYERS = 6;
export const GOALS = [0, 200, 500];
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

export interface Player extends BasePlayer {
  /** Only your own hand is sent to you; others are empty with `count` set. */
  hand: Card[];
  count: number;
  score: number;
  /** Shouted "Pepo!" in time for their last card. */
  called: boolean;
}

export type Phase = "lobby" | "playing" | "roundEnd" | "over";

export interface LogEntry {
  id: number;
  text: string;
}

export interface GameState {
  phase: Phase;
  players: Player[];
  extreme: boolean;
  /** Points to win; 0 = a single round. */
  goal: number;
  round: number;
  dealer: number;
  draw: Card[];
  deckLeft: number;
  discard: Card[];
  /** The colour to match (a wild sets it). */
  color: Color;
  turn: string | null;
  dir: 1 | -1;
  /** The player to move has drawn (or fired) this turn and may now play or pass. */
  drew: boolean;
  /** Someone went down to one card without shouting Pepo; anyone can catch them until the next move. */
  exposed: string | null;
  /** The last cannon shot, for the animation. */
  shot: { by: string; n: number; seq: number } | null;
  roundWinner: string | null;
  winner: string | null;
  log: LogEntry[];
  logSeq: number;
}

export type Action =
  | { type: "config"; extreme?: boolean; goal?: number }
  | { type: "start" }
  | { type: "play"; id: number; color?: Color }
  | { type: "draw" }
  | { type: "pass" }
  | { type: "pepo" }
  | { type: "catch"; who: string }
  | { type: "next" }
  | { type: "rematch" };

export const newGame = (): GameState => ({
  phase: "lobby",
  players: [],
  extreme: true,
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
  exposed: null,
  shot: null,
  roundWinner: null,
  winner: null,
  log: [],
  logSeq: 0,
});

// ---------------------------------------------------------------- cards

export const COLOR_NAME: Record<Color, string> = { lily: "Lily", lotus: "Lotus", sun: "Sun", dusk: "Dusk" };

export function cardName(c: Card): string {
  const col = c.color ? `${COLOR_NAME[c.color]} ` : "";
  if (typeof c.kind === "number") return `${col}${c.kind}`;
  return (
    col +
    { hop: "Hop", swirl: "Swirl", plus2: "+2", splash: "Splash", wild: "Pepe", wild4: "Pepe +4" }[c.kind]
  );
}

/** Points a card is worth to the round's winner when it's left in someone's hand. */
export const points = (c: Card) => (typeof c.kind === "number" ? c.kind : c.kind === "wild" || c.kind === "wild4" ? 50 : 20);

export function fullDeck(extreme: boolean): Card[] {
  const cards: Omit<Card, "id">[] = [];
  for (const color of COLORS) {
    cards.push({ color, kind: 0 });
    for (let n = 1; n <= 9; n++) cards.push({ color, kind: n }, { color, kind: n });
    for (const k of ["hop", "swirl", "plus2"] as const) cards.push({ color, kind: k }, { color, kind: k });
    if (extreme) cards.push({ color, kind: "splash" });
  }
  for (let i = 0; i < 4; i++) cards.push({ color: null, kind: "wild" }, { color: null, kind: "wild4" });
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
  if (c.color === null) return true;
  const t = top(s);
  return c.color === s.color || (!!t && t.kind === c.kind);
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

/** The seat `steps` places after `id` in the current direction. */
export function seatAfter(s: GameState, id: string, steps = 1): string {
  const i = s.players.findIndex((p) => p.id === id);
  const n = s.players.length;
  return s.players[(((i + s.dir * steps) % n) + n) % n].id;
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
  let total = 0;
  for (let i = 0; i < shots; i++) total += cannonShot(rnd);
  const [next] = take(s, pid, total);
  const seq = (s.shot?.seq ?? 0) + 1;
  const name = playerName(s, pid);
  return log(
    { ...next, shot: { by: pid, n: total, seq } },
    total === 0 ? `💨 The Lily Cannon puffs at ${name}… nothing! Phew.` : `💥 The Lily Cannon blasts ${total} card${total === 1 ? "" : "s"} at ${name}!`,
  );
}

/** A penalty: draw `n` (classic) or fire the cannon `shots` times (Extreme). */
function punish(s: GameState, pid: string, n: number, shots: number): GameState {
  if (s.extreme) return fire(s, pid, shots);
  const [next] = take(s, pid, n);
  return log(next, `${playerName(s, pid)} draws ${n}.`);
}

function nextTurn(s: GameState, steps = 1): GameState {
  return { ...s, turn: seatAfter(s, s.turn!, steps), drew: false };
}

// ---------------------------------------------------------------- dealing

function deal(s: GameState, dealer: number): GameState {
  let draw = shuffle(fullDeck(s.extreme));
  const players = s.players.map((p) => {
    const hand = draw.slice(0, HAND);
    draw = draw.slice(HAND);
    return { ...p, hand, count: HAND, called: false };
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
    draw,
    deckLeft: draw.length,
    discard: [start],
    color: start.color ?? "lily",
    dir: 1,
    drew: false,
    exposed: null,
    shot: null,
    roundWinner: null,
    winner: null,
    turn: players[(dealer + 1) % players.length].id,
  };
  return log(next, `Round ${next.round}. ${cardName(start)} starts the pile.`);
}

function startGame(s: GameState): GameState {
  const players = s.players.map((p) => ({ ...p, score: 0 }));
  return deal({ ...s, players, round: 0, log: [] }, Math.floor(Math.random() * players.length));
}

export function addPlayer(s: GameState, p: { id: string; name: string; bot: boolean }): GameState {
  if (s.phase !== "lobby") throw new Error("The game has already started.");
  if (s.players.length >= MAX_PLAYERS) throw new Error("The table is full.");
  if (s.players.some((x) => x.id === p.id)) return s;
  return { ...s, players: [...s.players, { ...p, online: true, hand: [], count: 0, score: 0, called: false }] };
}

export function removePlayer(s: GameState, id: string): GameState {
  if (s.phase !== "lobby") throw new Error("Can only remove players in the lobby.");
  return { ...s, players: s.players.filter((p) => p.id !== id) };
}

// ---------------------------------------------------------------- playing

function endRound(s: GameState, winner: string): GameState {
  const gain = s.players.filter((p) => p.id !== winner).reduce((a, p) => a + p.hand.reduce((b, c) => b + points(c), 0), 0);
  let next = patch(s, winner, (p) => ({ ...p, score: p.score + gain }));
  next = { ...next, turn: null, drew: false, exposed: null, roundWinner: winner };
  const w = find(next, winner);
  next = log(next, `🐸 ${w.name} is out of cards and scores ${gain}!`);
  if (s.goal === 0 || w.score >= s.goal) return log({ ...next, phase: "over", winner }, `${w.name} wins the game! 👑`);
  return { ...next, phase: "roundEnd" };
}

function play(s: GameState, pid: string, id: number, chosen?: Color): GameState {
  const me = find(s, pid);
  const card = me.hand.find((c) => c.id === id);
  if (!card) throw new Error("You don't have that card.");
  if (!canPlay(s, card)) throw new Error(`That doesn't match — play a ${COLOR_NAME[s.color]} card or a ${cardName(top(s)!).replace(/^\w+ /, "")}.`);
  if (card.color === null && (!chosen || !COLORS.includes(chosen))) throw new Error("Pick a colour for your Pepe.");

  const hand = me.hand.filter((c) => c.id !== id);
  let next = patch(s, pid, (p) => ({ ...p, hand, count: hand.length, called: hand.length === 1 ? p.called : false }));
  next = { ...next, discard: [...next.discard, card], color: card.color ?? chosen!, exposed: null };
  next = log(next, `${me.name} plays ${cardName(card)}${card.color === null ? ` and picks ${COLOR_NAME[chosen!]}` : ""}.`);

  if (hand.length === 0) return endRound(next, pid);
  if (hand.length === 1 && !me.called) next = { ...next, exposed: pid };

  const two = s.players.length === 2;
  switch (card.kind) {
    case "hop":
      next = log(next, `${playerName(next, seatAfter(next, pid))} is hopped over.`);
      return nextTurn(next, 2);
    case "swirl":
      next = { ...next, dir: (next.dir * -1) as 1 | -1 };
      next = log(next, "The pond swirls the other way.");
      return two ? nextTurn(next, 2) : nextTurn(next);
    case "plus2": {
      const victim = seatAfter(next, pid);
      next = punish(next, victim, 2, 1);
      return nextTurn(next, 2);
    }
    case "wild4": {
      const victim = seatAfter(next, pid);
      next = punish(next, victim, 4, 2);
      return nextTurn(next, 2);
    }
    case "splash": {
      for (const p of next.players) if (p.id !== pid) next = fire(next, p.id, 1);
      return nextTurn(next);
    }
    default:
      return nextTurn(next);
  }
}

export function apply(s: GameState, pid: string, a: Action): GameState {
  switch (a.type) {
    case "config": {
      if (s.phase !== "lobby") throw new Error("Already started.");
      let next = s;
      if (a.extreme !== undefined) next = { ...next, extreme: !!a.extreme };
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
      return log(after, `${playerName(s, a.who)} draws 2.`);
    }
    case "play":
    case "draw":
    case "pass": {
      if (s.phase !== "playing" || s.turn !== pid) throw new Error("It's not your turn.");
      const cleared = s.exposed && s.exposed !== pid ? { ...s, exposed: null } : s;
      if (a.type === "play") return play(cleared, pid, a.id, a.color);
      if (a.type === "pass") {
        if (!s.drew) throw new Error(s.extreme ? "Fire the cannon first." : "Draw a card first.");
        return nextTurn(log(cleared, `${playerName(s, pid)} passes.`));
      }
      if (s.drew) throw new Error("You already drew this turn — play or pass.");
      if (s.extreme) {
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

/** Everyone sees their own hand; for the others only how many cards they hold. */
export function viewFor(s: GameState, pid: string): GameState {
  return {
    ...s,
    draw: [],
    deckLeft: s.draw.length,
    players: s.players.map((p) => (p.id === pid ? p : { ...p, hand: [], count: p.hand.length })),
  };
}

export const toMove = (s: GameState): string | null => (s.phase === "playing" ? s.turn : null);
