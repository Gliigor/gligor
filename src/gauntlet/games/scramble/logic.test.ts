import { describe, expect, it } from "vitest";
import { isRealWord, judge, makePuzzle, scoreOf } from "./logic";
import { ANSWERS6 } from "./data";

describe("firefly letters", () => {
  it("is deterministic and never shows the word in order", () => {
    for (let i = 0; i < 200; i++) {
      const a = makePuzzle(`s${i}`);
      expect(makePuzzle(`s${i}`)).toEqual(a);
      expect([5, 6]).toContain(a.word.length);
      expect(a.order.slice().sort()).toEqual(a.word.split("").sort());
      if (new Set(a.word).size > 1) expect(a.order.join("")).not.toBe(a.word);
      expect(a.spots).toHaveLength(a.word.length);
      a.spots.forEach((s) => {
        expect(s.x).toBeGreaterThanOrEqual(5);
        expect(s.x).toBeLessThanOrEqual(95);
      });
    }
  });

  it("knows every answer is a real word", () => {
    ANSWERS6.split(" ").forEach((w) => expect(isRealWord(w)).toBe(true));
  });

  it("accepts any real anagram, refuses wrong letters and non-words", () => {
    const p = { word: "silent", order: [], spots: [] };
    expect(judge(p, "SILENT")).toBe("ok");
    expect(judge(p, "listen")).toBe("ok");
    expect(judge(p, "enlist")).toBe("ok");
    expect(judge(p, "lisent")).toBe("word");
    expect(judge(p, "silence")).toBe("letters");
    expect(judge({ word: "heart", order: [], spots: [] }, "earth")).toBe("ok");
  });

  it("gives the bonus only without help", () => {
    expect(scoreOf(0, false, false)).toBe(-8);
    expect(scoreOf(2, false, true)).toBe(35);
  });
});
