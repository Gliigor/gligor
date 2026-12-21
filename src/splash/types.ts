import type { BasePlayer } from "@/games/net";

export const MAX_PLAYERS = 8;
export const JUMPS = 7;
export const TURN_MS = 25_000;
export const CALL_BONUS = 2;
export const GOLD_BONUS = 3;
export const CAP = 8;

export const padLetter = (n: number) => "ABCDEFGHI"[n];

export type Power = "double" | "pounce";
export type Pick = { pad: number; power: Power | null };
export interface Player extends BasePlayer {
  score: number;
  /** One public signal per jump. A different landing is a bluff. */
  claim: number | null;
  ready: boolean;
  /** Hidden from rivals until all frogs have committed. */
  pick: Pick | null;
  /** Powers remaining. Consumption is public only after the reveal. */
  powers: Power[];
}
export interface Landing {
  id: string;
  pad: number;
  power: Power | null;
  claim: number | null;
  gain: number;
  outcome: "solo" | "steal" | "splash";
}
export interface Round {
  jump: number;
  pads: number[];
  golden: number | null;
  landings: Landing[];
}
export interface GameState {
  phase: "lobby" | "picking" | "reveal" | "over";
  players: Player[];
  /** Increments even across rematches. */
  token: number;
  jump: number;
  /** Values before this jump, including during its reveal. */
  pads: number[];
  golden: number | null;
  history: Round[];
  winners: string[];
  /** Host clock only. Guests use remainingMs. */
  startedAt: number | null;
  remainingMs?: number | null;
}
export type Action =
  | { type: "start" }
  | { type: "claim"; token: number; pad: number }
  | { type: "lock"; token: number; pad: number; power: Power | null }
  | { type: "timeout"; token: number }
  | { type: "next"; token: number }
  | { type: "rematch"; token: number };
