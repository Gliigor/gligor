import { describe, expect, it } from "vitest";
import { createRng } from "../../rng";
import {
  COLS,
  PAIRS,
  ROWS,
  SYMBOLS,
  dealCards,
  flip,
  hideMismatch,
  isFaceUp,
  isMismatch,
  isSolved,
  moveCursor,
  newGame,
  pairsFound,
  type PairsState,
} from "./logic";

const seeds = Array.from({ length: 300 }, (_, i) => `${String.fromCharCode(65 + (i % 26))}A${i}:${i % 12}:pairs`);

/** A player with perfect memory: plays a known pair if it has one, otherwise explores in reading order. */
function solvePerfectMemory(start: PairsState): { state: PairsState; turns: number } {
  let s = start;
  const seen = new Map<number, string>();
  let turns = 0;
  const knownPair = () => {
    const bySymbol = new Map<string, number>();
    for (const [i, sym] of seen) {
      if (s.matched[i]) continue;
      const other = bySymbol.get(sym);
      if (other !== undefined) return [other, i];
      bySymbol.set(sym, i);
    }
    return null;
  };
  const nextUnknown = () => s.cards.findIndex((_, i) => !seen.has(i) && !s.matched[i] && !s.open.includes(i));
  while (!isSolved(s) && turns < 100) {
    turns++;
    const pair = knownPair();
    if (pair) {
      s = flip(flip(s, pair[0]), pair[1]);
      continue;
    }
    const a = nextUnknown();
    s = flip(s, a);
    seen.set(a, s.cards[a]);
    const partner = [...seen].find(([i, sym]) => i !== a && sym === s.cards[a] && !s.matched[i]);
    const b = partner ? partner[0] : nextUnknown();
    s = flip(s, b);
    seen.set(b, s.cards[b]);
    s = hideMismatch(s);
  }
  return { state: s, turns };
}

describe("pairs logic", () => {
  it("deals the same board for the same seed", () => {
    for (const seed of seeds.slice(0, 50)) expect(dealCards(seed)).toEqual(dealCards(seed));
    const boards = new Set(seeds.map((s) => dealCards(s).join(",")));
    expect(boards.size).toBe(seeds.length);
  });

  it("deals a 4x4 board of distinct forest symbols, each exactly twice", () => {
    expect(COLS * ROWS).toBe(16);
    expect(PAIRS).toBe(8);
    for (const seed of seeds) {
      const cards = dealCards(seed);
      expect(cards).toHaveLength(16);
      const counts = new Map<string, number>();
      for (const c of cards) counts.set(c, (counts.get(c) ?? 0) + 1);
      expect(counts.size).toBe(PAIRS);
      for (const [sym, n] of counts) {
        expect(SYMBOLS).toContain(sym);
        expect(n).toBe(2);
      }
    }
  });

  it("varies which symbols appear and where", () => {
    const used = new Set(seeds.flatMap((s) => dealCards(s)));
    expect(used.size).toBe(SYMBOLS.length);
    const firstCard = new Set(seeds.map((s) => dealCards(s)[0]));
    expect(firstCard.size).toBeGreaterThan(10);
  });

  it("matches two equal cards and counts a turn", () => {
    const s0 = newGame("match-test");
    const a = 0;
    const b = s0.cards.indexOf(s0.cards[0], 1);
    const s1 = flip(s0, a);
    expect(s1.open).toEqual([a]);
    expect(s1.moves).toBe(0);
    const s2 = flip(s1, b);
    expect(s2.matched[a] && s2.matched[b]).toBe(true);
    expect(s2.open).toEqual([]);
    expect(s2.moves).toBe(1);
    expect(pairsFound(s2)).toBe(1);
    expect(flip(s2, a)).toBe(s2);
  });

  it("keeps a mismatch face up until it is hidden or another card is flipped", () => {
    const s0 = newGame("mismatch-test");
    const a = 0;
    const b = s0.cards.findIndex((c) => c !== s0.cards[0]);
    const s2 = flip(flip(s0, a), b);
    expect(isMismatch(s2)).toBe(true);
    expect(isFaceUp(s2, a) && isFaceUp(s2, b)).toBe(true);
    expect(s2.moves).toBe(1);
    expect(hideMismatch(s2).open).toEqual([]);
    const c = s0.cards.findIndex((_, i) => i !== a && i !== b);
    const s3 = flip(s2, c);
    expect(s3.open).toEqual([c]);
    expect(s3.moves).toBe(1);
    expect(flip(flip(s0, a), a).open).toEqual([a]);
    expect(flip(s0, -1)).toBe(s0);
    expect(flip(s0, 16)).toBe(s0);
  });

  it("is always solvable: a perfect-memory player clears every board in at most 16 turns", () => {
    let total = 0;
    for (const seed of seeds) {
      const { state, turns } = solvePerfectMemory(newGame(seed));
      expect(isSolved(state)).toBe(true);
      expect(pairsFound(state)).toBe(PAIRS);
      expect(turns).toBeLessThanOrEqual(2 * PAIRS);
      expect(state.moves).toBe(turns);
      total += turns;
    }
    const avg = total / seeds.length;
    expect(avg).toBeGreaterThan(9);
    expect(avg).toBeLessThan(15);
  });

  it("has no fail state: even random tapping finishes", () => {
    for (const seed of seeds.slice(0, 60)) {
      const rng = createRng(`tapper:${seed}`);
      let s = newGame(seed);
      let taps = 0;
      while (!isSolved(s) && taps < 20000) {
        s = flip(s, rng.int(16));
        taps++;
      }
      expect(isSolved(s)).toBe(true);
    }
  });

  it("moves the cursor within the 4x4 grid", () => {
    expect(moveCursor(0, "ArrowLeft")).toBe(0);
    expect(moveCursor(0, "ArrowUp")).toBe(0);
    expect(moveCursor(0, "ArrowRight")).toBe(1);
    expect(moveCursor(0, "ArrowDown")).toBe(4);
    expect(moveCursor(3, "ArrowRight")).toBe(3);
    expect(moveCursor(4, "ArrowLeft")).toBe(4);
    expect(moveCursor(15, "ArrowDown")).toBe(15);
    expect(moveCursor(15, "ArrowUp")).toBe(11);
    expect(moveCursor(6, "Home")).toBe(4);
    expect(moveCursor(6, "End")).toBe(7);
    expect(moveCursor(6, "x")).toBe(6);
  });
});
