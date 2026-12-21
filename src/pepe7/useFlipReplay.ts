import { useEffect, useState } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { GameState } from "./engine";

/** A reconnect should not replay a chain that finished several turns ago. */
export function useFlipReplay(v: GameState) {
  const reduced = useReducedMotion();
  const runs = v.flips ?? [];
  const latest = runs[runs.length - 1];
  const current = latest && latest.draws[latest.draws.length - 1].seq === v.flash?.seq ? latest : null;
  const [played, setPlayed] = useState(() => current ? current.id - 1 : latest?.id ?? 0);
  const pending = reduced ? undefined : runs.find((run) => run.id > played);
  const lastId = latest?.id;
  useEffect(() => {
    if (reduced && lastId != null) setPlayed(lastId);
  }, [reduced, lastId]);
  return { pending, setPlayed, current };
}
