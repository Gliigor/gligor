import { GameDef } from "@/games/net";
import { withSocial } from "@/games/social";
import { Action, GameState, MAX_PLAYERS, addPlayer, apply, newGame, removePlayer, viewFor, waitingOn } from "./engine";
import { botMove, botName, safeMove } from "./bot";

const base: GameDef<GameState, Action> = {
  id: "pepe7",
  maxPlayers: MAX_PLAYERS,
  create: newGame,
  addPlayer,
  removePlayer,
  apply,
  viewFor,
  hostOnly: ["start", "config"],
  toMove: waitingOn,
  botMove,
  safeMove,
  botName,
  botDelay: () => 800 + Math.random() * 700,
};

/** Pepe 7 with table chat and claps. */
export const pepe7 = withSocial(base);
