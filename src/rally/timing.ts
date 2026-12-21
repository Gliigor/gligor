import { replay } from "./sim/car";
import type { Track } from "./sim/track";

/** The simulation records checkpoints on whole ticks but interpolates the finish. */
export function crossingTimes(splits: number[], ticks: number): number[] {
  return splits.map((time, i) => i === splits.length - 1 ? ticks : time);
}

/** Use one immutable recording for the car and the gaps, even if the board changes. */
export function recordedTimes(track: Track, run: { inputs: Uint8Array; ticks: number }) {
  const timing = replay(track, run.inputs);
  if (timing.finished === null || (timing.exact ?? timing.finished) !== run.ticks) return null;
  return { splits: crossingTimes(timing.splits, run.ticks), speeds: timing.splitSpeeds };
}

export interface Sector {
  index: number;
  label: string;
  start: number;
  duration: number;
  best: number;
}

/** Lose time only within this sector, regardless of the gap at the previous gate. */
export function sectors(times: number[], pb: number[]): Sector[] {
  return times.map((time, index) => {
    const start = times[index - 1] ?? 0;
    const from = index === 0 ? "Start" : `CP ${index}`;
    const to = index === times.length - 1 ? "Finish" : `CP ${index + 1}`;
    return {
      index, start, label: `${from} → ${to}`,
      duration: time - start,
      best: pb[index] - (pb[index - 1] ?? 0),
    };
  });
}

export interface Practice {
  sector: Sector;
  inputs: Uint8Array;
}
