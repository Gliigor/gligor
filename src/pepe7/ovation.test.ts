import { describe, expect, it } from "vitest";
import { GameState, addPlayer, apply, newGame, owesClap, toMove } from "./engine";
import { botMove } from "./bot";

/** Plays bot moves until someone makes a Pepe 7 (or gives up after many games). */
function findPepe7(): GameState {
  for (let g = 0; g < 400; g++) {
    let s = newGame();
    s = addPlayer(s, { id: "a", name: "Ann", bot: false });
    s = addPlayer(s, { id: "b", name: "Bot", bot: true });
    s = addPlayer(s, { id: "c", name: "Cee", bot: false });
    s = apply({ ...s, goal: 300 }, "a", { type: "start" });
    for (let i = 0; i < 400 && s.phase === "playing"; i++) {
      const pid = toMove(s);
      if (!pid) break;
      s = apply(s, pid, botMove(s, pid));
    }
    if (s.ovation) return s;
  }
  throw new Error("no Pepe 7 in 400 games");
}

describe("pepe 7 ovation", () => {
  it("makes everyone else clap before the next round", () => {
    let s = findPepe7();
    const o = s.ovation!;
    expect(o.waiting).not.toContain(o.hero);
    expect(o.waiting.length).toBe(2);
    if (s.phase === "roundEnd") expect(() => apply(s, o.hero, { type: "next" })).toThrow(/clap/);
    // a bot that owes a clap goes first, so it never holds the table up
    expect(owesClap(s)).toBe(o.waiting.includes("b") ? "b" : o.waiting[0]);
    for (const pid of [...o.waiting]) s = apply(s, pid, { type: "bravo" });
    expect(owesClap(s)).toBeNull();
    expect(s.ovation!.clapped).toHaveLength(2);
    // clapping twice changes nothing
    expect(apply(s, "a", { type: "bravo" })).toBe(s);
    if (s.phase === "roundEnd") {
      s = apply(s, o.hero, { type: "next" });
      expect(s.phase).toBe("playing");
      expect(s.ovation).toBeNull();
    }
  });
});
