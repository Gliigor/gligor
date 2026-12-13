import { describe, expect, it } from "vitest";
import { area, checkCut, clip, makePuzzle, measure, pointInPoly, scoreOf } from "./logic";

const square = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

describe("lily slice", () => {
  it("measures and clips polygons", () => {
    expect(area(square)).toBeCloseTo(1);
    const one = area(clip(square, { x: 0.25, y: -1 }, { x: 0.25, y: 2 }, true));
    const other = area(clip(square, { x: 0.25, y: -1 }, { x: 0.25, y: 2 }, false));
    expect(Math.min(one, other)).toBeCloseTo(0.25);
    expect(one + other).toBeCloseTo(1);
    expect(pointInPoly({ x: 0.5, y: 0.5 }, square)).toBe(true);
    expect(pointInPoly({ x: 1.5, y: 0.5 }, square)).toBe(false);
  });

  it("builds deterministic pads with the hole inside", () => {
    for (let i = 0; i < 60; i++) {
      const p = makePuzzle(`r${i}`);
      expect(makePuzzle(`r${i}`)).toEqual(p);
      p.hole.forEach((h) => expect(pointInPoly(h, p.pad)).toBe(true));
      expect(p.ratio[0]).toBeLessThanOrEqual(p.ratio[1]);
    }
  });

  it("splits a pad into two shares that add up, minus the hole", () => {
    const p = makePuzzle("halves");
    const a = { x: 0.5, y: -0.1 };
    const b = { x: 0.5, y: 1.1 };
    expect(checkCut(p, a, b)).toBe("ok");
    const m = measure(p, a, b);
    expect(m.left + m.right).toBeCloseTo(1);
    expect(m.small).toBeGreaterThan(0.2);
    expect(m.small).toBeLessThanOrEqual(0.5);
  });

  it("refuses cuts that start on the pad or miss it", () => {
    const p = makePuzzle("refuse");
    expect(checkCut(p, { x: 0.5, y: 0.5 }, { x: 0.5, y: 1.2 })).toBe("start-inside");
    expect(checkCut(p, { x: 0.02, y: 0.02 }, { x: 0.98, y: 0.03 })).toBe("miss");
  });

  it("scores like a bonus band", () => {
    expect(scoreOf(0)).toBe(-21);
    expect(scoreOf(7)).toBe(0);
    expect(scoreOf(10)).toBe(9);
    expect(scoreOf(60)).toBe(45);
  });
});
