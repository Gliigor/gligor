import type { GameDef } from "@/games/net";
import { withSocial } from "@/games/social";
import { botName } from "./bot";
import { addPlayer, apply, newGame, removePlayer, safeMove, toMove, viewFor } from "./engine";
import { MAX_PLAYERS, TURN_MS, type Action, type GameState } from "./types";

const base: GameDef<GameState, Action> = {
  id: "splash",
  maxPlayers: MAX_PLAYERS,
  create: newGame,
  addPlayer,
  removePlayer,
  apply,
  viewFor,
  hostOnly: ["start", "next", "rematch", "timeout"],
  preservesTurn: (a) => a.type === "claim",
  toMove,
  botName,
  // Bots resolve inside the engine. An absent human keeps both powers.
  botMove: safeMove,
  safeMove,
  botDelay: () => 800,
  turnLimit: {
    ms: TURN_MS,
    since: (s) => s.startedAt,
    timeout: (s) => ({ type: "timeout", token: s.token }),
  },
};

export const splash = withSocial(base);
