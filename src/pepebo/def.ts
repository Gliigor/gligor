import { GameDef } from "@/games/net";
import { withSocial } from "@/games/social";
import { botName } from "@/pepudo/bot";
import { Action, GameState, MAX_PLAYERS, addPlayer, apply, newGame, removePlayer, turnSeconds, viewFor } from "./engine";
import { botMove, safeMove } from "./bot";

const base: GameDef<GameState, Action> = {
  id: "pepebo",
  maxPlayers: MAX_PLAYERS,
  create: newGame,
  addPlayer,
  removePlayer,
  apply,
  viewFor,
  hostOnly: ["start", "config", "timeout"],
  toMove: (s) => (s.phase === "playing" ? s.turn : null),
  botMove,
  safeMove,
  botName,
  botDelay: () => 650 + Math.random() * 500,
  turnLimit: {
    ms: (s) => turnSeconds(s) * 1000,
    since: (s) => (s.phase === "playing" && turnSeconds(s) > 0 ? s.turnAt : null),
    timeout: () => ({ type: "timeout" }),
  },
};

/** Pepebo with table chat and cheers. */
export const pepebo = withSocial(base);
