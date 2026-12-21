import { describe, expect, it } from "vitest";
import { KEY_UP, replay } from "./sim/car";
import { makeTrack } from "./sim/track";
import { crossingTimes, recordedTimes, sectors } from "./timing";

const track = { ...makeTrack("2026-12-21"), checkpoints: [14, 17, 22], finish: 22 };
const inputs = new Uint8Array(200).fill(KEY_UP);
const timing = replay(track, inputs);
const ticks = timing.exact!;

describe("Rally recorded runs", () => {
  it("takes checkpoint speeds and times from the same recording as the ghost", () => {
    const run = recordedTimes(track, { inputs, ticks });
    expect(run?.speeds).toEqual(timing.splitSpeeds);
    expect(run?.splits).toEqual([...timing.splits.slice(0, 2), ticks]);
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

describe("Sector practice", () => {
  it("compares the interval itself even when the driver arrived late", () => {
    expect(sectors([120, 290, 501.5], [100, 280, 480.25])).toEqual([
      { index: 0, start: 0, label: "Start → CP 1", duration: 120, best: 100 },
      { index: 1, start: 120, label: "CP 1 → CP 2", duration: 170, best: 180 },
      { index: 2, start: 290, label: "CP 2 → Finish", duration: 211.5, best: 200.25 },
    ]);
  });
});
