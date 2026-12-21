import { GameState, turnSeconds } from "./engine";

export interface Countdown {
  turn: string;
  start: number;
  deadline: number;
}

/** Anchor the host's remaining duration to this device. Delayed snapshots must never buy extra time. */
export function syncCountdown(v: GameState, previous: Countdown | null, now: number): Countdown | null {
  const duration = turnSeconds(v) * 1000;
  if (!duration || v.phase !== "playing" || v.turn == null || v.turnAt == null) return null;
  // Older hosts sent only the start stamp.
  const remaining = v.turnRemainingMs ?? Math.max(0, Math.min(duration, v.turnAt + duration - now));
  const deadline = now + remaining;
  if (previous?.turn === v.turn && previous.start === v.turnAt && previous.deadline <= deadline) return previous;
  return { turn: v.turn, start: v.turnAt, deadline };
}

export function formatTurnTime(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
