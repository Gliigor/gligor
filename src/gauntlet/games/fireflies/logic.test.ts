import { describe, expect, it } from "vitest";
import {
  CELLS,
  MAX_MISTAKES,
  MAX_REPEATS,
  ROUNDS,
  ROUND_LENGTHS,
  ROUND_PAUSE_MS,
  SEQUENCE_LENGTH,
  generateSequence,
  initialState,
  moveCursor,
  playbackMs,
  press,
  progress,
  roundSteps,
  type PlayState,
} from "./logic";

const seeds = Array.from({ length: 500 }, (_, i) => `AAA${String.fromCharCode(65 + (i % 26))}:${i}:fireflies`);

/** Plays a whole game perfectly, returning every outcome in order. */
function playPerfect(seq: number[]) {
  let state: PlayState = initialState();
  const outcomes: string[] = [];
  for (let r = 0; r < ROUNDS; r++) {
    for (const cell of roundSteps(seq, r)) {
      const res = press(seq, state, cell);
      state = res.state;
      outcomes.push(res.outcome);
    }
  }
  return { state, outcomes };
}

describe("fireflies logic", () => {
  it("gives the same sequence for the same seed and varied ones across seeds", () => {
    expect(generateSequence("AAAA:0:fireflies")).toEqual(generateSequence("AAAA:0:fireflies"));
    const distinct = new Set(seeds.map((s) => generateSequence(s).join("")));
    expect(distinct.size).toBeGreaterThan(seeds.length * 0.97);
  });

  it("rounds grow from 3 to 6 steps, each round extending the previous one", () => {
    expect(ROUND_LENGTHS).toEqual([3, 4, 5, 6]);
    const seq = generateSequence("grow");
    for (let r = 1; r < ROUNDS; r++) {
      const prev = roundSteps(seq, r - 1);
      expect(roundSteps(seq, r).slice(0, prev.length)).toEqual(prev);
    }
    expect(roundSteps(seq, ROUNDS - 1)).toEqual(seq);
  });

  it("every seed gives a fair sequence: valid cells, no back-to-back repeats, spread out", () => {
    for (const s of seeds) {
      const seq = generateSequence(s);
      expect(seq).toHaveLength(SEQUENCE_LENGTH);
      const counts = new Array(CELLS).fill(0);
      seq.forEach((c, i) => {
        expect(Number.isInteger(c) && c >= 0 && c < CELLS).toBe(true);
        if (i > 0) expect(c).not.toBe(seq[i - 1]);
        counts[c]++;
      });
      expect(Math.max(...counts)).toBeLessThanOrEqual(MAX_REPEATS);
      expect(new Set(seq).size).toBeGreaterThanOrEqual(3);
    }
  });

  it("uses every firefly as a step across seeds", () => {
    const seen = new Array(CELLS).fill(0);
    for (const s of seeds) for (const c of generateSequence(s)) seen[c]++;
    const avg = (seeds.length * SEQUENCE_LENGTH) / CELLS;
    for (const n of seen) expect(Math.abs(n - avg)).toBeLessThan(avg * 0.25);
  });

  it("repeating what was shown always wins, on every seed", () => {
    for (const s of seeds) {
      const seq = generateSequence(s);
      const { state, outcomes } = playPerfect(seq);
      expect(outcomes.at(-1)).toBe("won");
      expect(outcomes.filter((o) => o === "round")).toHaveLength(ROUNDS - 1);
      expect(outcomes.filter((o) => o === "mistake" || o === "lost")).toHaveLength(0);
      expect(progress(state)).toBe(1);
    }
  });

  it("a mistake restarts the round and the third one loses", () => {
    const seq = generateSequence("oops");
    const wrong = (cell: number) => (cell + 1) % CELLS;
    let state = initialState();
    state = press(seq, state, seq[0]).state;
    expect(state.step).toBe(1);
    for (let m = 1; m <= MAX_MISTAKES; m++) {
      const res = press(seq, state, wrong(seq[state.step]));
      expect(res.outcome).toBe(m < MAX_MISTAKES ? "mistake" : "lost");
      expect(res.state).toEqual({ round: 0, step: 0, mistakes: m });
      state = res.state;
    }
  });

  it("can still win after two mistakes, replaying the same round", () => {
    const seq = generateSequence("recover");
    let state: PlayState = { round: 2, step: 0, mistakes: 0 };
    state = press(seq, state, (seq[0] + 4) % CELLS).state;
    state = press(seq, state, (seq[0] + 4) % CELLS).state;
    expect(state).toEqual({ round: 2, step: 0, mistakes: 2 });
    let last = "";
    for (let r = 2; r < ROUNDS; r++) for (const c of roundSteps(seq, r)) ({ state, outcome: last } = press(seq, state, c));
    expect(last).toBe("won");
  });

  it("progress rises monotonically", () => {
    const seq = generateSequence("progress");
    let state = initialState();
    let p = progress(state);
    expect(p).toBe(0);
    for (let r = 0; r < ROUNDS; r++)
      for (const c of roundSteps(seq, r)) {
        state = press(seq, state, c).state;
        expect(progress(state)).toBeGreaterThan(p);
        p = progress(state);
      }
  });

  it("a clean game takes roughly 30-40s (watching plus ~0.7s per tap)", () => {
    const watch = ROUND_LENGTHS.reduce((t, n) => t + playbackMs(n) + ROUND_PAUSE_MS, 0);
    const taps = ROUND_LENGTHS.reduce((t, n) => t + n, 0) * 700;
    expect((watch + taps) / 1000).toBeGreaterThan(28);
    expect((watch + taps) / 1000).toBeLessThan(42);
  });

  it("moves the cursor within the 3x3 grid", () => {
    expect(moveCursor(4, -1, 0)).toBe(1);
    expect(moveCursor(4, 0, 1)).toBe(5);
    expect(moveCursor(0, -1, -1)).toBe(0);
    expect(moveCursor(8, 1, 1)).toBe(8);
  });
});
