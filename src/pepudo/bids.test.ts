import { describe, expect, it } from "vitest";
import { MAX_DICE, MAX_PLAYERS, isValidBid, suggestedBid } from "./engine";

const bid = (qty: number, face: number) => ({ by: "a", qty, face });

describe("Pepudo raise controls", () => {
  it("opens on a strong regular face, never on wilds", () => {
    expect(suggestedBid(null, [1, 2, 5, 5], 8)).toEqual({ qty: 1, face: 5 });
    expect(suggestedBid(null, [1, 1], 4)?.face).not.toBe(1);
  });

  it("keeps the same face or raises to the next regular face when possible", () => {
    expect(suggestedBid(bid(3, 4), [], 10)).toEqual({ qty: 4, face: 4 });
    expect(suggestedBid(bid(10, 4), [], 10)).toEqual({ qty: 10, face: 5 });
  });

  it("finds the last legal switch to Pepes, including odd totals", () => {
    expect(suggestedBid(bid(10, 6), [], 10)).toEqual({ qty: 5, face: 1 });
    expect(suggestedBid(bid(9, 6), [], 9)).toEqual({ qty: 5, face: 1 });
  });

  it("offers only challenges once the bid reaches all Pepes", () => {
    expect(suggestedBid(bid(9, 1), [], 10)).toEqual({ qty: 10, face: 1 });
    expect(suggestedBid(bid(10, 1), [], 10)).toBeNull();
  });

  it("always suggests a legal raise if one exists at any table size", () => {
    for (let total = 2; total <= MAX_PLAYERS * MAX_DICE; total++) {
      for (let qty = 1; qty <= total; qty++) {
        for (let face = 1; face <= 6; face++) {
          const prev = bid(qty, face);
          const next = suggestedBid(prev, [], total);
          if (next) expect(isValidBid(prev, next.qty, next.face, total)).toBe(true);
          else expect(prev).toEqual(bid(total, 1));
        }
      }
    }
  });
});
