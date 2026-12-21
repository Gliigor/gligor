import { planBot, reactToCalls } from "./bot";
import {
  CALL_BONUS, CAP, GOLD_BONUS, JUMPS, MAX_PLAYERS, TURN_MS,
  type Action, type GameState, type Landing, type Pick, type Player, type Round,
} from "./types";

const randomIndex = (length: number) => Math.floor(Math.random() * length);
type Seat = { id: string; name: string; bot: boolean };

function freshPlayer(seat: Seat, online = true): Player {
  return {
    ...seat, online, score: 0, powers: ["double", "pounce"],
    claim: null, pick: null, ready: false,
  };
}

export const newGame = (): GameState => ({
  phase: "lobby", players: [], token: 0, jump: 0, pads: [], golden: null,
  history: [], winners: [], startedAt: null,
});

export function addPlayer(s: GameState, seat: Seat): GameState {
  if (s.players.some((p) => p.id === seat.id)) return s;
  if (s.phase !== "lobby") throw new Error("The game has already started.");
  if (s.players.length >= MAX_PLAYERS) throw new Error("The pond is full.");
  return { ...s, players: [...s.players, freshPlayer(seat)] };
}

export function removePlayer(s: GameState, id: string): GameState {
  if (s.phase !== "lobby") throw new Error("The game has already started.");
  return { ...s, players: s.players.filter((p) => p.id !== id) };
}

function openingPads(count: number) {
  const pads = Array.from({ length: count }, () => 2 + randomIndex(4));
  if (!pads.includes(5)) pads[randomIndex(count)] = 5;
  return pads;
}

/** Keep the old fly counts on screen throughout the reveal. */
function nextPads(round: Round) {
  return round.pads.map((flies, pad) => {
    const here = round.landings.filter((landing) => landing.pad === pad);
    if (here.some((landing) => landing.outcome !== "splash")) return 1;
    return Math.min(CAP, flies + (here.length ? 2 : 1));
  });
}

function openJump(s: GameState, pads: number[], now: number): GameState {
  const jump = s.jump + 1;
  const start: GameState = {
    ...s,
    phase: "picking",
    token: s.token + 1,
    jump,
    pads,
    golden: [3, 5, 7].includes(jump) ? randomIndex(pads.length) : null,
    players: s.players.map((p) => ({ ...p, claim: null, pick: null, ready: false })),
    startedAt: s.players.filter((p) => !p.bot).length >= 2 ? now : null,
  };
  // Keep one bot thinking until the human calls are in. All public bot
  // calls are fixed now, including that bot's potential bluff.
  const bots = start.players.filter((p) => p.bot);
  const thinking = bots.length ? bots[randomIndex(bots.length)].id : null;
  const players = start.players.map((p) => {
    if (!p.bot) return p;
    const { pad, power, claim } = planBot(viewFor(start, p.id, now), p.id);
    if (p.id === thinking) return { ...p, claim };
    return { ...p, pick: { pad, power }, claim, ready: true };
  });
  return revealIfReady({ ...start, players });
}

function landing(s: GameState, p: Player): Landing {
  const { pad, power } = p.pick!;
  const rivals = s.players.filter((other) => other.id !== p.id && other.pick!.pad === pad);
  const solo = rivals.length === 0;
  const steals = power === "pounce" && !rivals.some((other) => other.pick!.power === "pounce");
  const outcome = solo ? "solo" : steals ? "steal" : "splash";
  const flies = s.pads[pad] * (solo && power === "double" ? 2 : 1);
  const bonus = (p.claim === pad ? CALL_BONUS : 0) + (s.golden === pad ? GOLD_BONUS : 0);
  return { id: p.id, claim: p.claim, pad, power, outcome, gain: outcome === "splash" ? 0 : flies + bonus };
}

function revealIfReady(state: GameState): GameState {
  if (state.players.some((p) => !p.bot && !p.ready)) return state;
  const pending = state.players.find((p) => p.bot && !p.ready);
  let s = state;
  if (pending) {
    // Hide every pick and the order of locks, even the final human lock.
    const board = { ...state, players: state.players.map((p) => ({ ...p, ready: false, pick: null })) };
    const pick = reactToCalls(board, pending.id);
    s = { ...state, players: state.players.map((p) => p === pending ? { ...p, ready: true, pick } : p) };
  }
  const landings = s.players.map((p) => landing(s, p));
  const history = [...s.history, { jump: s.jump, pads: s.pads, golden: s.golden, landings }];
  // Spend powers together, including on collisions. No inventory changes before this point.
  const players = s.players.map((p, i) => ({
    ...p,
    score: p.score + landings[i].gain,
    powers: p.powers.filter((power) => power !== landings[i].power),
  }));
  const best = Math.max(...players.map((p) => p.score));
  const over = s.jump === JUMPS;
  const winners = over ? players.filter((p) => p.score === best).map((p) => p.id) : [];
  return { ...s, players, history, phase: over ? "over" : "reveal", winners, startedAt: null };
}

/** Honor a public call if present, otherwise jump at random. Never use a power on someone's behalf. */
function fallback(s: GameState, p: Player): Pick {
  return { pad: p.claim ?? randomIndex(s.pads.length), power: null };
}

export function safeMove(s: GameState, pid: string): Action {
  const p = s.players.find((seat) => seat.id === pid)!;
  return { type: "lock", token: s.token, ...fallback(s, p) };
}

export function apply(s: GameState, pid: string, a: Action, now = Date.now()): GameState {
  const me = s.players.find((p) => p.id === pid);
  if (!me) throw new Error("Only players at the table can jump.");
  if (a.type !== "start" && a.token !== s.token) throw new Error("That jump is over.");
  if (a.type === "start" || a.type === "rematch" || a.type === "next") {
    if (s.players[0].id !== pid) throw new Error("Only the host can do that.");
    if (a.type === "next") {
      if (s.phase !== "reveal") throw new Error("Finish this jump first.");
      return openJump(s, nextPads(s.history[s.history.length - 1]), now);
    }
    if (s.phase !== (a.type === "start" ? "lobby" : "over")) throw new Error("The game is underway.");
    if (s.players.length < 2) throw new Error("Need at least two players.");
    const players = s.players.map((p) => freshPlayer(p, p.online));
    return openJump({ ...s, players, jump: 0, history: [], winners: [] }, openingPads(players.length + 1), now);
  }
  if (s.phase !== "picking") throw new Error("Wait for the next jump.");
  if (a.type === "timeout") {
    // Only the host timer can send this action. It runs as the first pending seat.
    if (s.startedAt === null) throw new Error("This pond has no timer.");
    const players = s.players.map((p) => p.ready || p.bot ? p : { ...p, pick: fallback(s, p), ready: true });
    return revealIfReady({ ...s, players });
  }
  if (me.ready) throw new Error("You already locked in.");
  if (a.type !== "claim" && a.type !== "lock") throw new Error("Unknown move.");
  if (!Number.isInteger(a.pad) || a.pad < 0 || a.pad >= s.pads.length) throw new Error("Choose a lily pad.");
  if (a.type === "claim") {
    if (me.claim !== null) throw new Error("One call per jump.");
    return { ...s, players: s.players.map((p) => p === me ? { ...p, claim: a.pad } : p) };
  }
  if (a.power !== null && !me.powers.includes(a.power)) throw new Error("That power is unavailable.");
  const pick = { pad: a.pad, power: a.power };
  return revealIfReady({ ...s, players: s.players.map((p) => p === me ? { ...p, pick, ready: true } : p) });
}

// The table frame uses toMove on projected views to show a local turn indicator.
// The host scheduler uses it on the unprojected state to take over absent seats.
type SeatView = GameState & { viewer?: string };

export function viewFor(s: GameState, pid: string, now = Date.now()): SeatView {
  const remainingMs = s.startedAt === null ? null : Math.max(0, Math.min(TURN_MS, s.startedAt + TURN_MS - now));
  const players = s.players.map((p) => s.phase === "picking" && p.id !== pid ? { ...p, pick: null } : p);
  return { ...s, viewer: pid, players, remainingMs };
}

export function toMove(s: SeatView): string | null {
  if (s.phase !== "picking") return null;
  const pending = s.players.filter((p) => !p.bot && !p.ready);
  if (s.viewer !== undefined) return pending.find((p) => p.id === s.viewer)?.id ?? null;
  return (pending.find((p) => !p.online) ?? pending[0])?.id ?? null;
}
