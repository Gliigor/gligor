import { describe, expect, it } from "vitest";
import { isValidGuess, letterMarks, pickAnswer, score } from "./logic";
import { ANSWERS } from "./words";

describe("wordle logic", () => {
  it("picks the same word for the same seed", () => {
    expect(pickAnswer("ABCD:0:wordle")).toBe(pickAnswer("ABCD:0:wordle"));
    const words = new Set(Array.from({ length: 40 }, (_, i) => pickAnswer(`ABCD:${i}:wordle`)));
    expect(words.size).toBeGreaterThan(30);
  });

  it("only picks guessable 5-letter answers", () => {
    for (const w of ANSWERS.split(" ")) {
      expect(w).toMatch(/^[a-z]{5}$/);
      expect(isValidGuess(w)).toBe(true);
    }
  });

  it("validates guesses against the dictionary", () => {
    expect(isValidGuess("crane")).toBe(true);
    expect(isValidGuess("CRANE")).toBe(true);
    expect(isValidGuess("xqzzv")).toBe(false);
  });

  it("marks letters like Wordle, including repeats", () => {
    expect(score("crane", "crane")).toEqual(["hit", "hit", "hit", "hit", "hit"]);
    expect(score("speed", "abide")).toEqual(["miss", "miss", "near", "miss", "near"]);
    expect(score("eerie", "there")).toEqual(["near", "miss", "near", "miss", "hit"]);
    expect(score("llama", "hello")).toEqual(["near", "near", "miss", "miss", "miss"]);
  });

  it("keeps the best mark per key", () => {
    const marks = letterMarks(["slate", "crane"], "crane");
    expect(marks.c).toBe("hit");
    expect(marks.s).toBe("miss");
    expect(marks.a).toBe("hit");
  });
});
