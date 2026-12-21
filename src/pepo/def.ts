import { GameDef } from "@/games/net";
import { withSocial } from "@/games/social";
import { Action, GameState, MAX_PLAYERS, addPlayer, apply, newGame, removePlayer, toMove, viewFor } from "./engine";
import { botMove, botName, safeMove } from "./bot";

export const CATCH_PAUSE_MS = 4000;
export type TableState = GameState & {
  /** The host runs the timer. Views get a duration so phone clocks needn't agree. */
  catchStartedAt?: number;
  catchRemainingMs?: number;
};

const base: GameDef<TableState, Action | { type: "resume" }> = {
  id: "pepo",
  maxPlayers: MAX_PLAYERS,
  create: newGame,
  addPlayer,
  removePlayer,
  apply(s, pid, action) {
    // Resume the turn without taking a move. The catch stays valid until that
    // move, so a slow player still gives the table as long as they did before.
    if (action.type === "resume") return { ...s, catchStartedAt: undefined };
    if (s.catchStartedAt != null && action.type !== "catch" && action.type !== "pepo") {
      throw new Error("Give everyone a moment to call or catch PEPO!");
    }
    const next = apply(s, pid, action);
    // Check after swaps, passes and knockouts have resolved the final hand.
    if (action.type === "play" && next.exposed) return { ...next, catchStartedAt: Date.now() };
    if (s.catchStartedAt != null && !next.exposed) return { ...next, catchStartedAt: undefined };
    return next;
  },
  viewFor(s, pid) {
    const view = viewFor(s, pid);
    if (s.catchStartedAt == null) return view;
    const catchRemainingMs = Math.max(0, s.catchStartedAt + CATCH_PAUSE_MS - Date.now());
    return { ...view, catchStartedAt: undefined, catchRemainingMs };
  },
  hostOnly: ["start", "config", "resume"],
  toMove,
  botMove,
  safeMove,
  botName,
  // The host reschedules the normal bot delay as soon as play resumes.
  botDelay: (s) => (s.catchStartedAt != null ? CATCH_PAUSE_MS : 0)
    + 700 + Math.random() * 600 + (s.shot && s.shot.n > 0 ? 600 : 0),
  turnLimit: {
    ms: CATCH_PAUSE_MS,
    since: (s) => s.catchStartedAt ?? null,
    timeout: () => ({ type: "resume" }),
  },
};

/** Pepo with table chat and claps. */
export const pepo = withSocial(base);
