import { useEffect, useState } from "react";
import type { GameModule } from "./contract";
import { loadGame, registeredIds, registry } from "./registry";

export interface GamesState {
  modules: Record<string, GameModule> | null;
  /** Ids asked for that this build doesn't have. */
  missing: string[];
  error: string | null;
}

/** Loads the given games (default: every registered game) so rounds start instantly. */
export function useGames(ids?: string[] | null): GamesState {
  const key = (ids ?? registeredIds()).join(".");
  const [state, setState] = useState<GamesState>({ modules: null, missing: [], error: null });
  useEffect(() => {
    let dead = false;
    const wanted = [...new Set(key.split(".").filter(Boolean))];
    const missing = wanted.filter((id) => !registry[id]);
    const known = wanted.filter((id) => registry[id]);
    setState({ modules: null, missing, error: null });
    Promise.all(known.map((id) => loadGame(id).then((m) => [id, m] as const)))
      .then((pairs) => !dead && setState({ modules: Object.fromEntries(pairs), missing, error: null }))
      .catch((e) => !dead && setState({ modules: null, missing, error: String(e?.message ?? e) }));
    return () => {
      dead = true;
    };
  }, [key]);
  return state;
}
