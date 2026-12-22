import { replay } from "./sim/car";
import type { Track } from "./sim/track";

/** The last checkpoint is the finish line, so it always shows the official time. */
export function crossingTimes(splits: number[], ticks: number): number[] {
  return splits.map((time, i) => i === splits.length - 1 ? ticks : time);
}

/** Use one immutable recording for the car and the gaps, even if the board changes. */
export function recordedTimes(track: Track, run: { inputs: Uint8Array; ticks: number }) {
  const timing = replay(track, run.inputs);
  if (timing.finished === null || (timing.exact ?? timing.finished) !== run.ticks) return null;
  return { splits: crossingTimes(timing.exactSplits, run.ticks), speeds: timing.splitSpeeds };
}

/**
 * Several runs side by side: where everyone is after `ticks`, in order. The gap is to
 * the leader at the last checkpoint that driver has passed (0 for the leader there).
 */
export function standings<T extends { splits: number[] }>(runs: T[], ticks: number): { run: T; cp: number; gap: number | null }[] {
  return runs
    .map((run) => {
      const cp = run.splits.filter((t) => t <= ticks).length;
      const at = run.splits[cp - 1];
      return { run, cp, at, gap: cp ? at - Math.min(...runs.map((o) => o.splits[cp - 1])) : null };
    })
    .sort((a, b) => b.cp - a.cp || (a.at ?? 0) - (b.at ?? 0))
    .map(({ run, cp, gap }) => ({ run, cp, gap }));
}

export interface Sector {
  /** The gate practice starts from is the one before this (0 = the start line). */
  index: number;
  /** The gate where practice ends: the same as index for one sector, or the finish. */
  end: number;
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
      index, end: index, start, label: `${from} → ${to}`,
      duration: time - start,
      best: pb[index] - (pb[index - 1] ?? 0),
    };
  });
}

/** From the start of one sector all the way to the finish line. */
export function toFinish(rows: Sector[], from: number): Sector {
  const rest = rows.slice(from);
  return {
    ...rows[from],
    end: rows.length - 1,
    label: `${rows[from].label.split(" → ")[0]} → Finish`,
    duration: rest.reduce((sum, r) => sum + r.duration, 0),
    best: rest.reduce((sum, r) => sum + r.best, 0),
  };
}

export interface Practice {
  sector: Sector;
  inputs: Uint8Array;
}
