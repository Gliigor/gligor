import { describe, expect, it } from "vitest";
import {
  DIAL_MAX,
  MAX_ANGLE,
  MAX_GUESSES,
  MIN_ANGLE,
  TOLERANCE,
  bandOf,
  bisectGuess,
  dialAngle,
  figureLayout,
  generatePuzzle,
  judge,
  judgeAll,
  remainingRange,
  typeDigit,
} from "./logic";

const seeds = Array.from({ length: 500 }, (_, i) => `AAB${String.fromCharCode(65 + (i % 26))}:${i}:angle`);

/** Plays with the wider/narrower hints alone, never looking at the picture. */
function blindSolve(target: number): number[] {
  const guesses: number[] = [];
  while (guesses.length < MAX_GUESSES) {
    const g = bisectGuess(judgeAll(target, guesses));
    guesses.push(g);
    if (judge(target, g).hit) break;
  }
  return guesses;
}

describe("angle logic", () => {
  it("gives the same puzzle for the same seed and varied ones across seeds", () => {
    expect(generatePuzzle("AAAA:0:angle")).toEqual(generatePuzzle("AAAA:0:angle"));
    const targets = new Set(seeds.map((s) => generatePuzzle(s).target));
    expect(targets.size).toBeGreaterThan(120);
    const rotations = new Set(seeds.slice(0, 50).map((s) => generatePuzzle(s).rotation));
    expect(rotations.size).toBeGreaterThan(40);
  });

  it("keeps every target a whole degree in range, with sane ray lengths", () => {
    for (const s of seeds) {
      const p = generatePuzzle(s);
      expect(Number.isInteger(p.target)).toBe(true);
      expect(p.target).toBeGreaterThanOrEqual(MIN_ANGLE);
      expect(p.target).toBeLessThanOrEqual(MAX_ANGLE);
      expect(p.rotation).toBeGreaterThanOrEqual(0);
      expect(p.rotation).toBeLessThan(360);
      expect(Math.max(...p.lengths)).toBe(1);
      expect(Math.min(...p.lengths)).toBeGreaterThanOrEqual(0.72);
    }
  });

  it("is always winnable within the guess limit from the hints alone", () => {
    for (let t = MIN_ANGLE; t <= MAX_ANGLE; t++) {
      const guesses = blindSolve(t);
      expect(guesses.length).toBeLessThanOrEqual(MAX_GUESSES);
      expect(judge(t, guesses[guesses.length - 1]).hit).toBe(true);
    }
    for (const s of seeds) {
      const { target } = generatePuzzle(s);
      expect(judge(target, blindSolve(target).at(-1)!).hit).toBe(true);
    }
  });

  it("never rules out the real answer", () => {
    for (let t = MIN_ANGLE; t <= MAX_ANGLE; t++) {
      for (const g of [0, 7, 45, 90, 133, 180, t - 4, t + 4]) {
        const [lo, hi] = remainingRange([judge(t, g)]);
        expect(t).toBeGreaterThanOrEqual(lo);
        expect(t).toBeLessThanOrEqual(hi);
      }
    }
  });

  it("wins within the tolerance and says which way to go otherwise", () => {
    expect(judge(50, 50 + TOLERANCE).hit).toBe(true);
    expect(judge(50, 50 - TOLERANCE).hit).toBe(true);
    expect(judge(50, 50 + TOLERANCE + 1)).toMatchObject({ hit: false, direction: "narrower" });
    expect(judge(50, 50 - TOLERANCE - 1)).toMatchObject({ hit: false, direction: "wider" });
    expect(judge(50, 52).direction).toBeNull();
  });

  it("reports hotter and colder against the previous guess", () => {
    expect(judgeAll(100, [40, 80, 130, 70]).map((f) => f.trend)).toEqual([null, "hotter", "colder", "same"]);
  });

  it("orders the temperature bands by distance", () => {
    const order = ["bullseye", "scorching", "hot", "warm", "cool", "cold"];
    let last = 0;
    for (let off = 0; off <= DIAL_MAX; off++) {
      const i = order.indexOf(bandOf(off));
      expect(i).toBeGreaterThanOrEqual(last);
      last = i;
    }
    expect(bandOf(TOLERANCE)).toBe("bullseye");
    expect(bandOf(TOLERANCE + 1)).toBe("scorching");
  });

  it("draws the figure with the true angle, inside the box", () => {
    for (const s of seeds.slice(0, 200)) {
      const p = generatePuzzle(s);
      const { vertex, tips } = figureLayout(p, 100, 12);
      for (const q of [vertex, ...tips]) {
        expect(q.x).toBeGreaterThanOrEqual(11.999);
        expect(q.x).toBeLessThanOrEqual(88.001);
        expect(q.y).toBeGreaterThanOrEqual(11.999);
        expect(q.y).toBeLessThanOrEqual(88.001);
      }
      const a = tips.map((t) => Math.atan2(t.y - vertex.y, t.x - vertex.x));
      let between = Math.abs(((a[0] - a[1]) * 180) / Math.PI) % 360;
      if (between > 180) between = 360 - between;
      expect(between).toBeCloseTo(p.target, 6);
    }
  });

  it("reads the dial from a pointer position", () => {
    expect(dialAngle(100, 100, 200, 100)).toBe(0);
    expect(dialAngle(100, 100, 100, 0)).toBe(90);
    expect(dialAngle(100, 100, 0, 100)).toBe(180);
    expect(dialAngle(100, 100, 150, 50)).toBe(45);
    expect(dialAngle(100, 100, 190, 130)).toBe(0);
    expect(dialAngle(100, 100, 10, 130)).toBe(180);
  });

  it("builds typed numbers digit by digit", () => {
    expect(typeDigit("", "4")).toBe("4");
    expect(typeDigit("4", "7")).toBe("47");
    expect(typeDigit("17", "5")).toBe("175");
    expect(typeDigit("18", "5")).toBe("5");
    expect(typeDigit("123", "4")).toBe("4");
    expect(typeDigit("0", "6")).toBe("6");
  });
});
