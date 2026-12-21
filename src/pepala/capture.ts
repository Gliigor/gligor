import { Capture, EGG_OPTIONS, PITS, isOwnPit, ownPits, sow } from "./engine";

// One URL-safe character per hole, including stores (at most 60 eggs), then
// one for the opening pit. No names, player IDs, room code or claimed score.
const digits = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const prefix = "v1";
const holes = 2 * (PITS + 1);

export function encodeCapture({ pits, from }: Capture): string {
  return prefix + [...pits, from].map(n => digits[n]).join("");
}

export function decodeCapture(token: string): Capture | null {
  if (token.length !== prefix.length + holes + 1 || !token.startsWith(prefix)) return null;
  const pits = token.slice(prefix.length).split("").map(char => digits.indexOf(char));
  if (pits.some(n => n < 0)) return null;
  const from = pits.pop()!;
  const seat = from < PITS ? 0 : 1;
  if (!isOwnPit(seat, from) || !pits[from]) return null;
  const total = pits.reduce((sum, n) => sum + n, 0);
  if (!EGG_OPTIONS.includes(total / (2 * PITS))) return null;
  if (!ownPits(1 - seat).some(i => pits[i] > 0)) return null;

  // Only accept moves that actually capture, regardless of store gains or sweeps.
  const { capture } = sow(pits, seat, from);
  return capture ? { pits, seat, from, eggs: capture.eggs } : null;
}

export function guessCapture({ pits, seat, eggs }: Capture, pit: number) {
  if (!Number.isInteger(pit) || !isOwnPit(seat, pit) || !pits[pit]) return null;
  const caught = sow(pits, seat, pit).capture?.eggs ?? 0;
  return { pit, caught, success: caught >= eggs };
}
