import { GameState, MERCY, Player, seatAfter } from "./engine";

// Use only the public table state so each guest sees the same expressions,
// including when joining mid-stack. No timer or play-by-play log needed.
export function frogReaction(s: GameState, p: Player) {
  if (p.out) return "out";
  if (s.roundWinner === p.id) return "dance";
  if (s.phase !== "playing") return "calm";

  if (s.stack) {
    if (s.turn === p.id) return s.stack.min === 10 ? "pop" : "panic";
    // The minimum is the last card's value. Any excess came from earlier
    // cards, and the player who countered sits before the new target.
    if (s.stack.total > s.stack.min && seatAfter(s, p.id) === s.turn) return "laugh";
  }
  if (s.mode === "nomercy" && p.count >= MERCY - 5) return "sweat";
  return p.count === 1 ? "smug" : "calm";
}
