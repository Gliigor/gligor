import { describe, expect, it } from "vitest";
import { KEY_UP, replay } from "./sim/car";
import { makeTrack } from "./sim/track";
import { crossingTimes, recordedTimes, sectors, standings, toFinish } from "./timing";

const track = { ...makeTrack("2026-12-21"), checkpoints: [14, 17, 22], finish: 22 };
const inputs = new Uint8Array(200).fill(KEY_UP);
const timing = replay(track, inputs);
const ticks = timing.exact!;

describe("Rally recorded runs", () => {
  it("takes checkpoint speeds and times from the same recording as the ghost", () => {
    const run = recordedTimes(track, { inputs, ticks });
    expect(run?.speeds).toEqual(timing.splitSpeeds);
    expect(run?.splits).toEqual([...timing.exactSplits.slice(0, 2), ticks]);
    // To the thousandth: inside the step in which the car passed the gate, not on it.
    timing.exactSplits.forEach((t, k) => {
      expect(t).toBeGreaterThanOrEqual(timing.splits[k] - 1);
      expect(t).toBeLessThanOrEqual(timing.splits[k]);
    });
    expect(timing.exactSplits.some((t) => t % 1 !== 0)).toBe(true);
    expect(timing.exactSplits[2]).toBe(ticks);
    expect(run?.splits[2]).not.toBe(timing.finished);
  });

  it("declines unfinished or incompatible recordings", () => {
    expect(recordedTimes(track, { inputs, ticks: ticks + 1 })).toBeNull();
    expect(recordedTimes(track, { inputs: inputs.slice(0, 3), ticks })).toBeNull();
  });

  it("does not overwrite PB checkpoint ticks", () => {
    const splits = [120, 300, 453];
    expect(crossingTimes(splits, 452.56)).toEqual([120, 300, 452.56]);
    expect(splits[2]).toBe(453);
  });
});

describe("Group replay standings", () => {
  const a = { id: "a", splits: [100, 200, 300] };
  const b = { id: "b", splits: [98.5, 204, 310] };
  const at = (t: number) => standings([a, b], t).map((r) => [r.run.id, r.cp, r.gap]);
  it("orders drivers by the last checkpoint they passed", () => {
    expect(at(50)).toEqual([["a", 0, null], ["b", 0, null]]);
    expect(at(150)).toEqual([["b", 1, 0], ["a", 1, 1.5]]);
    expect(at(202)).toEqual([["a", 2, 0], ["b", 1, 0]]);
    expect(at(400)).toEqual([["a", 3, 0], ["b", 3, 10]]);
  });
});

describe("Sector practice", () => {
  it("compares the interval itself even when the driver arrived late", () => {
    expect(sectors([120, 290, 501.5], [100, 280, 480.25])).toEqual([
      { index: 0, end: 0, start: 0, label: "Start → CP 1", duration: 120, best: 100 },
      { index: 1, end: 1, start: 120, label: "CP 1 → CP 2", duration: 170, best: 180 },
      { index: 2, end: 2, start: 290, label: "CP 2 → Finish", duration: 211.5, best: 200.25 },
    ]);
  });

  it("can run from a checkpoint to the finish", () => {
    const rows = sectors([120, 290, 501.5], [100, 280, 480.25]);
    expect(toFinish(rows, 1)).toEqual({ index: 1, end: 2, start: 120, label: "CP 1 → Finish", duration: 381.5, best: 380.25 });
  });
});
