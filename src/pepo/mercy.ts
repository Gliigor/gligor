import { MERCY, type GameState, type Player } from "./engine";

/** An eliminated hand has already been emptied by the host. */
export function mercyLevel({ count, out }: Pick<Player, "count" | "out">) {
  if (out) return "out";
  const left = MERCY - count;
  if (left <= 1) return "last";
  if (left === 2) return "critical";
  if (left <= 5) return "warning";
}

/** One heartbeat for the table even when several players are at risk. */
export function heartbeatInterval(v: GameState) {
  if (v.mode !== "nomercy" || v.phase !== "playing") return 0;
  const levels = v.players.map(mercyLevel);
  if (levels.includes("last")) return 740;
  if (levels.includes("critical")) return 960;
  return 0;
}
