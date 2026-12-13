import type { GameModule } from "./contract";

/**
 * THE game registry. One line per game, each on its own reserved slot.
 *
 * To add your game, replace ONLY your own slot comment with one line:
 *   "<id>": () => import("./games/<id>"),
 *
 * Keep the blank line above and below every slot: that is what lets ~10 game
 * PRs merge in any order without conflicts. Don't reorder, don't touch other
 * slots. A game that has no slot takes the first free "extra-N" slot and says
 * so in its PR. Order here doesn't matter; the run order comes from the seed.
 */
export const registry: Record<string, () => Promise<{ default: GameModule }>> = {
  wordle: () => import("./games/wordle"),

  minesweeper: () => import("./games/minesweeper"),

  angle: () => import("./games/angle"),

  pairs: () => import("./games/pairs"),

  sudoku6: () => import("./games/sudoku6"),

  queens: () => import("./games/queens"),

  tango: () => import("./games/tango"),

  nonogram: () => import("./games/nonogram"),

  slide: () => import("./games/slide"),

  lightsout: () => import("./games/lightsout"),

  pipes: () => import("./games/pipes"),

  fireflies: () => import("./games/fireflies"),

  // slot: extra-1

  // slot: extra-2

  // slot: extra-3

  // slot: extra-4
};

export const registeredIds = (): string[] => Object.keys(registry).sort();

const cache = new Map<string, Promise<GameModule>>();

/** Loads a game's code (each game is its own lazy chunk). */
export function loadGame(id: string): Promise<GameModule> {
  const load = registry[id];
  if (!load) return Promise.reject(new Error(`Unknown game "${id}"`));
  let p = cache.get(id);
  if (!p) {
    p = load().then((m) => m.default);
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}
