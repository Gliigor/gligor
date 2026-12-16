// Whether the calling game page is the one on screen. Game pages stay mounted
// (and keep playing) after you navigate away; hidden ones read false here.
import { createContext, useContext } from "react";

export const StageVisible = createContext(true);
export const useStageVisible = () => useContext(StageVisible);

/** Games with a live room or a game in progress, by route. */
export interface LiveGame {
  path: string;
  name: string;
}

let live: LiveGame[] = [];
const listeners = new Set<() => void>();

export function markLive(path: string, game: LiveGame | null) {
  const rest = live.filter((g) => g.path !== path);
  live = game ? [...rest, game] : rest;
  listeners.forEach((l) => l());
}

export const liveGames = () => live;
export function subscribeLive(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
