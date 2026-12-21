import { GameDef } from "@/games/net";
import { withSocial } from "@/games/social";
import { Action, GameState, MAX_PLAYERS, addPlayer, apply, newGame, oneDieLeft, removePlayer, toMove, viewFor } from "./engine";
import { botMove, botName, safeMove } from "./bot";

const base: GameDef<GameState, Action> = {
  id: "peperoll",
  maxPlayers: MAX_PLAYERS,
  create: newGame,
  addPlayer,
  removePlayer,
  apply,
  viewFor,
  hostOnly: ["config", "start", "next"],
  toMove,
  botMove,
  safeMove,
  botName,
  // Long enough after a roll for everyone to see the dice land.
  botDelay: (s) => s.duel ? 300 : (s.rolls === 0 ? 800 : oneDieLeft(s) ? 1450 : 700) + Math.random() * 300,
};

/** Pepe Roll with table chat and claps. */
export const peperoll = withSocial(base);
