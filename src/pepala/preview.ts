import { STORE, isOwnPit, sow } from "./engine";

/** Forecast from the same move the host would run, without changing the board. */
export function previewMove(pits: number[], seat: number, from: number) {
  if (!isOwnPit(seat, from) || !pits[from]) return null;
  const { path, again, capture, over } = sow(pits, seat, from);
  const last = path[path.length - 1];
  const landing = last === STORE[seat] ? "Your frog" : isOwnPit(seat, last) ? "Your side" : "Their side";
  const result = capture ? `Capture ${capture.eggs} eggs` : again ? "Extra turn" : landing;
  return { from, last, opposite: capture?.opposite, label: over ? `${result} · Game ends` : result };
}
