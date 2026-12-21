import { drawValue, GameState, MERCY } from "./engine";

/** Only public information is available to guests. Stop at the stack total so
 *  an older draw card under the first one doesn't appear in this chain. */
export function stackPreview(total: number, count: number, { deckLeft, discard }: Pick<GameState, "deckLeft" | "discard">) {
  const links: number[] = [];
  let remaining = total;
  for (let i = discard.length - 1; i >= 0 && remaining > 0; i--) {
    const n = drawValue(discard[i]);
    if (!n || n > remaining) break;
    links.unshift(n);
    remaining -= n;
  }
  // A reshuffle can hide earlier links. Only the top discard stays on the table.
  const chain = remaining ? [remaining, ...links] : links;
  const projected = count + Math.min(total, deckLeft + Math.max(0, discard.length - 1));
  const out = projected >= MERCY;
  const heat = out || total >= 12 ? 3 : total >= 6 ? 2 : 1;
  return { chain, projected, out, heat };
}
