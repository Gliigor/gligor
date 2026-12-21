import { expect, it } from "vitest";
import { raceReplay } from "./replay";

const split = (ms: number, adj = 0) => ({ id: "angle", outcome: "solved" as const, ms, adj });

it("tracks adjusted positions, the biggest swing and the last change of leader through ties", () => {
  const me = [split(20000), split(20000, -15000), split(15000), split(10000, 15000)];
  const vs = [split(10000), split(15000), split(20000), split(8000)];
  const chart = raceReplay(me, vs);
  expect(chart.points.map((p) => p.gap)).toEqual([-10000, 0, 5000, -12000]);
  expect(chart.points[3]).toMatchObject({ swing: -17000, mySplit: 25000, theirSplit: 8000 });
  expect(chart.largest).toBe(3);
  expect(chart.lastPass).toBe(3);
  expect(raceReplay(me.slice(0, 3), vs).lastPass).toBe(2);
});

it("applies the clock floor cumulatively and does not invent a pass from a tie", () => {
  const early = split(5000, -10000);
  const chart = raceReplay([early, split(10000)], [early, split(8000)]);
  expect(chart.points.map((p) => p.mine)).toEqual([0, 5000]);
  expect(chart.lastPass).toBe(-1);
  expect(raceReplay([early], [early]).largest).toBe(-1);
});
