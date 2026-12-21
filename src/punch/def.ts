import type { BasePlayer, GameDef } from "@/games/net";
import { botInput, botName } from "./bots";
import type { Battle, Input } from "./model";
import { createBattle, step } from "./sim";

export type Skill = "easy" | "normal" | "hard";
export type Action =
  | { type: "start"; skill?: Skill }
  | { type: "rematch"; token: number }
  | { type: "setup"; token: number }
  | { type: "input"; token: number; input: Input }
  | { type: "tick"; token: number; steps: number; input: Input };

export interface Game {
  phase: "lobby" | "fight" | "over";
  players: BasePlayer[];
  token: number;
  skill: Skill;
  battle: Battle | null;
  wins: number[];
  // Only the host stores pending controls. Inputs never determine a position or score.
  controls?: (Input & { at: number } | undefined)[];
}

export const IDLE: Input = { x: 0, y: 0, punch: false, hop: false };
const SNAPSHOT = 5;
const INPUT_TTL = 20;

function read(input: Input): Input {
  if (!input || !Number.isFinite(input.x) || !Number.isFinite(input.y) ||
      typeof input.hop !== "boolean" || typeof input.punch !== "boolean") {
    throw new Error("Invalid controls.");
  }
  const length = Math.max(1, Math.hypot(input.x, input.y));
  return { x: input.x / length, y: input.y / length, punch: input.punch, hop: input.hop };
}

export function apply(s: Game, pid: string, a: Action): Game {
  const seat = s.players.findIndex(p => p.id === pid);
  if (seat < 0) throw new Error("Join the ring first.");
  if (a.type !== "input" && seat !== 0) throw new Error("Only the host can do that.");
  if (a.type !== "start" && a.token !== s.token) return s;
  if (a.type === "setup") {
    if (s.phase !== "over" || s.players.slice(1).some(p => !p.bot)) throw new Error("Finish the solo match first.");
    return { ...s, phase: "lobby", players: [s.players[0]], battle: null, controls: [], wins: [] };
  }
  if (a.type === "start" || a.type === "rematch") {
    if (s.phase !== (a.type === "start" ? "lobby" : "over")) throw new Error("Wait for the bell.");
    if (s.players.length < 2) throw new Error("Need at least two fighters.");
    const skill = a.type === "start" ? a.skill ?? "normal" : s.skill;
    if (!["easy", "normal", "hard"].includes(skill)) throw new Error("Choose a valid difficulty.");
    return {
      ...s, phase: "fight", token: s.token + 1, controls: [], skill,
      battle: createBattle(s.players.length),
      wins: s.wins.length ? s.wins : s.players.map(() => 0),
    };
  }
  if (s.phase !== "fight" || !s.battle) return s;
  const controls = s.controls?.slice() ?? [];
  if (a.type === "input") {
    if (s.battle.bodies[seat].outAt !== null) return s;
    const next = read(a.input);
    // Don't lose a short tap if its release arrives before the next physics step.
    const prev = controls[seat];
    controls[seat] = {
      ...next, at: s.battle.t,
      punch: next.punch || !!prev?.punch, hop: next.hop || !!prev?.hop,
    };
    return { ...s, controls };
  }
  if (a.type !== "tick" || !Number.isInteger(a.steps) || a.steps < 1 || a.steps > 8) {
    throw new Error("Invalid simulation step.");
  }
  const host = read(a.input);
  const battle: Battle = { ...s.battle, bodies: s.battle.bodies.map(b => ({ ...b })) };
  for (let i = 0; i < a.steps && !battle.winners; i++) {
    const inputs = s.players.map((p, j) => {
      if (battle.bodies[j].outAt !== null) return IDLE;
      if (p.bot || !p.online) return botInput(battle, j, s.skill);
      if (j === 0) return i ? { ...host, punch: false, hop: false } : host;
      const input = controls[j];
      if (!input || battle.t - input.at >= INPUT_TTL) return IDLE;
      if (input.punch || input.hop) controls[j] = { ...input, punch: false, hop: false };
      return input;
    });
    step(battle, inputs);
  }
  if (!battle.winners) return { ...s, battle, controls };
  const wins = s.wins.map((n, j) => n + Number(battle.winners!.length === 1 && battle.winners![0] === j));
  return { ...s, battle, phase: "over", wins, controls: [] };
}

export const punch: GameDef<Game, Action> = {
  id: "punch",
  maxPlayers: 4,
  create: () => ({ phase: "lobby", players: [], token: 0, skill: "normal", battle: null, wins: [] }),
  addPlayer: (s, p) => {
    if (s.players.some(player => player.id === p.id)) return s;
    if (s.phase !== "lobby") throw new Error("The fight has already started.");
    if (s.players.length >= 4) throw new Error("The ring is full.");
    return { ...s, players: [...s.players, { ...p, online: true }] };
  },
  removePlayer: (s, id) => {
    if (s.phase !== "lobby") throw new Error("Finish the fight first.");
    return { ...s, players: s.players.filter(p => p.id !== id) };
  },
  apply,
  viewFor: s => ({ ...s, controls: undefined }),
  hostOnly: ["start", "rematch", "setup", "tick"],
  preservesTurn: a => a.type === "input" || a.type === "tick",
  deferBroadcast: (prev, next, a) => {
    if (a.type === "input") return true;
    if (a.type !== "tick" || !prev.battle || !next.battle || next.phase !== "fight") return false;
    return Math.floor(prev.battle.t / SNAPSHOT) === Math.floor(next.battle.t / SNAPSHOT);
  },
  botName,
  // Fighters all move simultaneously. The host advances bots on the same clock.
  toMove: () => null,
  botDelay: () => 0,
  botMove: s => ({ type: "input", token: s.token, input: IDLE }),
  safeMove: s => ({ type: "input", token: s.token, input: IDLE }),
};
