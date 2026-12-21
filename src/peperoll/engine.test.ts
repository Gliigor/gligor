import { describe, expect, it } from "vitest";
import { CATS, GameState, Player, addPlayer, apply, newGame, options, scoreFor, total } from "./engine";
import { botMove, safeMove } from "./bot";

const P = (card: Player["card"] = {}, pepes = 0): Player => ({ id: "a", name: "A", bot: false, online: true, card, pepes });

describe("scoring", () => {
  it("scores each box", () => {
    expect(scoreFor([3, 3, 3, 5, 6], "threes")).toBe(9);
    expect(scoreFor([3, 3, 3, 5, 6], "three")).toBe(20);
    expect(scoreFor([3, 3, 3, 5, 6], "four")).toBe(0);
    expect(scoreFor([2, 2, 5, 5, 5], "full")).toBe(25);
    expect(scoreFor([5, 5, 5, 5, 5], "full")).toBe(0);
    expect(scoreFor([1, 2, 3, 4, 6], "small")).toBe(30);
    expect(scoreFor([3, 4, 5, 6, 6], "small")).toBe(30);
    expect(scoreFor([1, 2, 3, 5, 6], "small")).toBe(0);
    expect(scoreFor([2, 3, 4, 5, 6], "large")).toBe(40);
    expect(scoreFor([4, 4, 4, 4, 4], "pepe")).toBe(50);
    expect(scoreFor([1, 2, 3, 4, 6], "chance")).toBe(16);
  });
  it("adds the upper bonus and PEPE bonuses to the total", () => {
    const p = P({ ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18, pepe: 50 }, 1);
    expect(total(p)).toBe(63 + 35 + 50 + 100);
  });
  it("applies the joker rule for a second five of a kind", () => {
    // upper box open: must use it
    expect(options(P({ pepe: 50 }), [4, 4, 4, 4, 4])).toEqual({ fours: 20 });
    // upper box filled: any lower box for full points
    const o = options(P({ pepe: 50, fours: 12 }), [4, 4, 4, 4, 4]);
    expect(o.full).toBe(25);
    expect(o.large).toBe(40);
    expect(o.chance).toBe(20);
    expect(o.ones).toBeUndefined();
    // no lower box left: an upper box for 0
    const all = P({ pepe: 0, fours: 12, three: 1, four: 1, full: 1, small: 1, large: 1, chance: 1 });
    expect(options(all, [4, 4, 4, 4, 4])).toEqual({ ones: 0, twos: 0, threes: 0, fives: 0, sixes: 0 });
  });
});

const table = (n: number): GameState => {
  let s = newGame();
  for (let i = 0; i < n; i++) s = addPlayer(s, { id: `p${i}`, name: `P${i}`, bot: true });
  return apply(s, "p0", { type: "start" });
};

describe("a game", () => {
  it("lets you roll three times, keep dice and must fill a box", () => {
    let s = table(2);
    const me = s.turn!;
    expect(() => apply(s, me, { type: "score", cat: "chance" })).toThrow(/Roll first/);
    s = apply(s, me, { type: "roll" });
    const kept = s.dice[0];
    s = apply(s, me, { type: "hold", i: 0 });
    s = apply(s, me, { type: "roll" });
    expect(s.dice[0]).toBe(kept);
    expect(s.roll.rolled[0]).toBe(false);
    s = apply(s, me, { type: "roll" });
    expect(() => apply(s, me, { type: "roll" })).toThrow(/No rolls left/);
    s = apply(s, me, { type: "score", cat: "chance" });
    expect(s.turn).not.toBe(me);
    expect(s.rolls).toBe(0);
  });

  it("gives rematch scores and rolls fresh IDs even if the reset snapshot is missed", () => {
    let s = table(2);
    for (const cat of CATS) {
      for (let i = 0; i < 2; i++) {
        s = apply(s, s.turn!, { type: "roll" });
        s = apply({ ...s, dice: [1, 2, 3, 4, 5] }, s.turn!, { type: "score", cat });
      }
    }
    expect(s.phase).toBe("over");
    const last = s.scored!.seq;
    const roll = s.roll.seq;
    s = apply(s, "p0", { type: "rematch" });
    expect(s.scored).toBeNull();
    s = apply(s, s.turn!, { type: "roll" });
    expect(s.roll.seq).toBeGreaterThan(roll);
    s = apply(s, s.turn!, { type: "score", cat: "chance" });
    expect(s.scored!.seq).toBeGreaterThan(last);
  });

  it("bots finish whole games with full scorecards", () => {
    for (let g = 0; g < 15; g++) {
      let s = table(2 + (g % 5));
      let moves = 0;
      while (s.phase === "playing" && moves < 10000) {
        const id = s.turn!;
        try {
          s = apply(s, id, botMove(s, id));
        } catch {
          s = apply(s, id, safeMove(s, id));
        }
        moves++;
      }
      expect(s.phase).toBe("over");
      expect(s.players.every((p) => CATS.every((c) => p.card[c] !== undefined))).toBe(true);
      expect(s.winners.length).toBeGreaterThan(0);
    }
  });

  it("the bot scores well above random play", () => {
    let sum = 0;
    const games = 12;
    for (let g = 0; g < games; g++) {
      let s = table(2);
      while (s.phase === "playing") {
        const id = s.turn!;
        s = apply(s, id, botMove(s, id));
      }
      sum += total(s.players[0]);
    }
    // random box-filling averages around 100; a decent player gets 200+
    expect(sum / games).toBeGreaterThan(170);
  });
});
