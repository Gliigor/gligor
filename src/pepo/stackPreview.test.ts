import { describe, expect, it } from "vitest";
import { Card } from "./engine";
import { stackPreview } from "./stackPreview";

const discard = (...kinds: Card["kind"][]): Card[] => kinds.map((kind, id) => ({ id, kind, color: null }));

describe("No Mercy stack preview", () => {
  it("separates consecutive stacks and shows the exact knockout boundary", () => {
    const pile = { deckLeft: 40, discard: discard("wild10", "plus2", "plus4", "wild6") };
    expect(stackPreview(12, 13, pile)).toMatchObject({ chain: [2, 4, 6], projected: 25, out: true });
    expect(stackPreview(12, 12, pile)).toMatchObject({ projected: 24, out: false });
  });

  it("counts only drawable cards after a reshuffle and keeps the running total", () => {
    const pile = { deckLeft: 2, discard: discard(1, 8, "wild6") };
    expect(stackPreview(10, 20, pile)).toMatchObject({ chain: [4, 6], projected: 24, out: false });
  });

  it("intensifies on larger stacks or an imminent knockout", () => {
    const pile = { deckLeft: 70, discard: discard("plus2") };
    expect([2, 6, 12].map((n) => stackPreview(n, 5, pile).heat)).toEqual([1, 2, 3]);
    expect(stackPreview(2, 23, pile).heat).toBe(3);
  });
});
