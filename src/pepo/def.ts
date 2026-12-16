import { GameDef } from "@/games/net";
import { withSocial } from "@/games/social";
import { Action, GameState, MAX_PLAYERS, addPlayer, apply, newGame, removePlayer, toMove, viewFor } from "./engine";
import { botMove, botName, safeMove } from "./bot";

const base: GameDef<GameState, Action> = {
  id: "pepo",
  maxPlayers: MAX_PLAYERS,
  create: newGame,
  addPlayer,
  removePlayer,
  apply,
  viewFor,
  hostOnly: ["start", "config"],
  toMove,
  botMove,
  safeMove,
  botName,
  // A little longer after a cannon shot, so everyone sees the cards fly.
  botDelay: (s) => 700 + Math.random() * 600 + (s.shot && s.shot.n > 0 ? 600 : 0),
};

/** Pepo with table chat and claps. */
export const pepo = withSocial(base);
