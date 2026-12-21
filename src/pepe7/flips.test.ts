import { describe, expect, it } from "vitest";
import { BONUS, Card, GameState, addPlayer, apply, newGame, roundScore, viewFor } from "./engine";

const six = [1, 2, 3, 4, 5, 6];

function table(draw: Card[], nums = six, chance = false): GameState {
  let s = newGame();
  for (const id of ["a", "b", "c"]) s = addPlayer(s, { id, name: id, bot: false });
  const players = [{ ...s.players[0], nums, chance }, ...s.players.slice(1)];
  return { ...s, phase: "playing", round: 1, turn: "a", players, draw: [12, ...draw.slice().reverse()] };
}

function flip(s: GameState) {
  const action = { k: "choose", by: "b", card: "flip3" } as const;
  return apply({ ...s, tasks: [action] }, "b", { type: "target", to: "a" });
}

describe("Flip Three replays", () => {
  it("shows every player the actual cards, including the saved duplicate, without sending the next one", () => {
    const s = flip(table([1, "+4", 7], six, true));
    const v = viewFor(s);
    expect(s.draw).toEqual([12]);
    expect(v.draw).toEqual([]);
    expect(v.flips![0].draws.map((d) => [d.card, d.effect])).toEqual([[1, "save"], ["+4", "modifier"], [7, "seven"]]);
    expect(v.players[0].last).toBe(21 + 7 + 4 + BONUS);
    expect(v.ovation?.hero).toBe("a");
  });

  it("stops at the seventh distinct number, even when the new number is zero", () => {
    const s = flip(table([0, 4, 2]));
    expect(s.flips![0].draws).toMatchObject([{ card: 0, effect: "seven" }]);
    expect(s.draw).toEqual([12, 2, 4]);
    expect(s.players[0].total).toBe(21 + BONUS);
  });

  it("stops at a bust and drops any held actions", () => {
    const s = flip(table(["freeze", 5, 8]));
    expect(s.flips![0].draws.map((d) => d.effect)).toEqual(["held", "bust"]);
    expect(s.draw).toEqual([12, 8]);
    expect(s.tasks).toEqual([]);
    expect(s.discard).toContain("freeze");
    expect(roundScore(s.players[0])).toBe(0);
  });

  it("keeps waiting actions in order, including a spare shield", () => {
    const s = flip(table(["chance", "chance", "freeze"], [2]));
    expect(s.flips![0].draws.map((d) => d.effect)).toEqual(["protection", "held", "held"]);
    expect(s.tasks).toEqual([
      { k: "choose", by: "a", card: "chance" },
      { k: "choose", by: "a", card: "freeze" },
    ]);
  });

  it("keeps back-to-back runs distinct and clears them before the next deal", () => {
    const first = flip(table(["flip3", 3, 4, 5, 6, 8], [1]));
    const second = apply(first, "a", { type: "target", to: "b" });
    expect(second.flips!.map((r) => r.pid)).toEqual(["a", "b"]);
    expect(second.flips![0].id).toBeLessThan(second.flips![1].id);
    expect(first.flips).toHaveLength(1);
    const next = apply({ ...second, phase: "roundEnd" }, "a", { type: "next" });
    expect(next.flips).toEqual([]);
  });
});

describe("on six different numbers", () => {
  it("keeps the normal bank on a modifier or save and gives no points for a bust", () => {
    const hit = (card: Card, chance = false) => apply(table([card], six, chance), "a", { type: "hit" });
    const mod = hit("x2");
    expect(mod.flash).toMatchObject({ fromSix: true, effect: "modifier" });
    expect(roundScore(mod.players[0])).toBe(42);
    const saved = hit(5, true);
    expect(saved.flash).toMatchObject({ fromSix: true, effect: "save" });
    expect(roundScore(saved.players[0])).toBe(21);
    const bust = hit(5);
    expect(bust.flash).toMatchObject({ fromSix: true, effect: "bust" });
    expect(roundScore(bust.players[0])).toBe(0);
  });

  it("awards the bonus once, outside the multiplier, on any seventh unique number", () => {
    const s = table([12]);
    s.players[0].mods = ["x2", "+4"];
    expect(roundScore(s.players[0])).toBe(46);
    const next = apply(s, "a", { type: "hit" });
    expect(next.flash).toMatchObject({ fromSix: true, card: 12, effect: "seven" });
    expect(next.players[0].total).toBe(46 + 24 + BONUS);
  });
});
