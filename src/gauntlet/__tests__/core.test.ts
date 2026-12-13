import { describe, expect, it } from "vitest";
import { createRng, hashString } from "../rng";
import { MAX_ROUNDS, MIN_ROUNDS, RUN_BUDGET_SECONDS, buildPlan, roundSeed } from "../plan";
import {
  RUN_COUNT,
  RunResult,
  cleanCode,
  codeOf,
  dailyCode,
  decodeResult,
  encodeResult,
  formatTime,
  indexOf,
  penaltyOf,
  runNumber,
  totalOf,
} from "../race";

describe("rng", () => {
  it("is deterministic per seed", () => {
    const a = createRng("abc");
    const b = createRng("abc");
    const c = createRng("abd");
    const seqA = Array.from({ length: 5 }, () => a.next());
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(seqA);
    expect(Array.from({ length: 5 }, () => c.next())).not.toEqual(seqA);
    expect(hashString("x")).toBe(hashString("x"));
  });
  it("stays in range", () => {
    const r = createRng("range");
    for (let i = 0; i < 500; i++) {
      const n = r.int(7);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(7);
      const m = r.range(3, 5);
      expect(m).toBeGreaterThanOrEqual(3);
      expect(m).toBeLessThanOrEqual(5);
    }
    expect(r.shuffle([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe("plan", () => {
  const games = [
    { id: "wordle", targetSeconds: 60 },
    { id: "angle", targetSeconds: 30 },
    { id: "pairs", targetSeconds: 45 },
    { id: "nonogram", targetSeconds: 110 },
  ];

  it("is deterministic and independent of registry order", () => {
    expect(buildPlan("ABCD", games)).toEqual(buildPlan("ABCD", [...games].reverse()));
    expect(buildPlan("ABCD", games)).not.toEqual(buildPlan("WXYZ", games));
  });

  it("uses every game once before repeating and never twice in a row", () => {
    for (const code of ["ABCD", "QRST", "MNPQ", "KKKK"]) {
      const plan = buildPlan(code, games);
      expect(new Set(plan.slice(0, games.length)).size).toBe(games.length);
      for (let i = 1; i < plan.length; i++) expect(plan[i]).not.toBe(plan[i - 1]);
    }
  });

  it("fits the 5-10 minute budget", () => {
    const plan = buildPlan("ABCD", games);
    const total = plan.reduce((a, id) => a + games.find((g) => g.id === id)!.targetSeconds, 0);
    expect(plan.length).toBeGreaterThanOrEqual(MIN_ROUNDS);
    expect(plan.length).toBeLessThanOrEqual(MAX_ROUNDS);
    expect(total).toBeGreaterThanOrEqual(RUN_BUDGET_SECONDS);
    expect(total).toBeLessThanOrEqual(600);
  });

  it("works with a single game", () => {
    const plan = buildPlan("ABCD", [{ id: "wordle", targetSeconds: 60 }]);
    expect(plan.length).toBe(6);
    expect(new Set(plan)).toEqual(new Set(["wordle"]));
    expect(buildPlan("ABCD", [])).toEqual([]);
  });

  it("gives each round its own seed", () => {
    expect(roundSeed("ABCD", 0, "wordle")).not.toBe(roundSeed("ABCD", 1, "wordle"));
  });
});

describe("race", () => {
  const result: RunResult = {
    name: "Gligor",
    code: "ABCD",
    plan: ["wordle", "angle", "wordle"],
    splits: [
      { id: "wordle", ms: 41_200, outcome: "solved" },
      { id: "angle", ms: 3_100, outcome: "skipped" },
      { id: "wordle", ms: 58_000, outcome: "failed" },
    ],
    finishedAt: 1_765_000_000_000,
  };

  it("round-trips a result through a link", () => {
    const back = decodeResult(encodeResult(result))!;
    expect(back.name).toBe("Gligor");
    expect(back.plan).toEqual(result.plan);
    expect(back.splits.map((s) => s.outcome)).toEqual(["solved", "skipped", "failed"]);
    expect(back.splits.map((s) => s.ms)).toEqual([41_200, 3_100, 58_000]);
    expect(totalOf(back.splits)).toBe(totalOf(result.splits));
  });

  it("counts penalties for skipped and failed rounds", () => {
    expect(penaltyOf(result.splits)).toBe(120_000);
    expect(formatTime(totalOf(result.splits))).toBe("3:42.3");
  });

  it("keeps bonuses and penalties through a link", () => {
    const withAdj: RunResult = {
      ...result,
      splits: [
        { id: "wordle", ms: 41_200, outcome: "solved", adj: -15_000 },
        { id: "angle", ms: 46_100, outcome: "skipped", adj: 90_000 },
        { id: "wordle", ms: 58_000, outcome: "failed", adj: 60_000 },
      ],
    };
    const back = decodeResult(encodeResult(withAdj))!;
    expect(back.splits.map((s) => s.adj)).toEqual([-15_000, 90_000, 60_000]);
    expect(penaltyOf(back.splits)).toBe(135_000);
    expect(totalOf(back.splits)).toBe(totalOf(withAdj.splits));
  });

  it("never lets bonuses push a total below zero", () => {
    expect(totalOf([{ id: "wordle", ms: 5_000, outcome: "solved", adj: -15_000 }])).toBe(0);
  });

  it("rejects junk", () => {
    expect(decodeResult("not-base64!!")).toBeNull();
    expect(decodeResult(null)).toBeNull();
  });

  it("cleans codes", () => {
    expect(cleanCode("ab-c1d")).toBe("ABCD");
    expect(cleanCode("lol")).toBe("LOL");
  });

  it("numbers runs AAAA, AAAB, … ZZZZ", () => {
    expect(codeOf(0)).toBe("AAAA");
    expect(codeOf(1)).toBe("AAAB");
    expect(codeOf(25)).toBe("AAAZ");
    expect(codeOf(26)).toBe("AABA");
    expect(codeOf(RUN_COUNT - 1)).toBe("ZZZZ");
    expect(RUN_COUNT).toBe(456_976);
    for (const i of [0, 1, 27, 1234, 99_999, RUN_COUNT - 1]) expect(indexOf(codeOf(i))).toBe(i);
    expect(runNumber("AAAA")).toBe(1);
    expect(runNumber("AAAB")).toBe(2);
  });

  it("points Today's run into the sequence, one step per day", () => {
    expect(dailyCode(new Date(2026, 11, 12))).toBe("AAAA");
    expect(dailyCode(new Date(2026, 11, 12, 23, 59))).toBe("AAAA");
    expect(dailyCode(new Date(2026, 11, 13))).toBe("AAAB");
    expect(dailyCode(new Date(2027, 0, 12))).toBe(codeOf(31));
    expect(dailyCode(new Date(2026, 0, 1))).toBe("AAAA");
  });
});
