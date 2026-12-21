import { describe, expect, it, vi } from "vitest";
import { addPlayer, apply, Card, GameState, Mode, newGame, viewFor } from "./engine";
import { matchAwards } from "./awards";

const card = (id: number, kind: Card["kind"], color: Card["color"] = "lily"): Card => ({ id, kind, color });
const cards = (size: number) => Array.from({ length: size }, (_, i) => card(200 + i, 3, "sun"));

function table(mode: Mode, hands: Card[][], draw = cards(16)): GameState {
  const ready = hands.reduce((s, _, i) => addPlayer(s, { id: String(i), name: `Frog ${i}`, bot: false }), newGame());
  const s = apply({ ...ready, mode, goal: 0 }, "0", { type: "start" });
  return {
    ...s, draw, turn: "0", color: "lily", discard: [card(99, 5)], dir: 1,
    players: s.players.map((p, i) => ({ ...p, hand: hands[i], count: hands[i].length })),
  };
}

describe("Pepo match awards", () => {
  it("only shows earned awards at match end and keeps the running totals private", () => {
    const s = table("classic", [[card(1, "plus2")], [card(2, 6)]]);
    expect(viewFor(s, "1").stats).toBeUndefined();
    expect(viewFor(s, "1").awards).toBeUndefined();
    const end = apply(s, "0", { type: "play", id: 1 });
    const guest = viewFor(end, "1");
    expect(guest.stats).toBeUndefined();
    expect(guest.awards).toEqual([{ title: "Pond King", winners: ["0"], detail: "Match winner" }]);
    expect(guest.awards).toEqual(viewFor(end, "0").awards);
    expect(end.players[0].score).toBe(6);
  });

  it("credits each stack contributor only when paid, including a knockout draw, and counts the incoming counter", () => {
    let s = table("nomercy", [[card(1, "plus2"), card(2, 2)], [card(3, "wild6", null), card(4, 1)], cards(20)]);
    s = apply(s, "0", { type: "play", id: 1 });
    s = apply(s, "1", { type: "play", id: 3, color: "lily" });
    expect(s.stats.totals["0"].inflicted).toBe(0);
    const paid = apply(s, "2", { type: "draw" });
    expect(s.stats.totals["1"].inflicted).toBe(0);
    expect(paid.stats.totals["0"].inflicted).toBe(2);
    expect(paid.players[2].out).toBe(true);
    const end = apply(paid, "0", { type: "play", id: 2 });
    expect(matchAwards(end)).toEqual([
      { title: "Pond King", winners: ["0"], detail: "Match winner" },
      { title: "The Betrayer", winners: ["1"], detail: "6 cards inflicted" },
      { title: "Card Magnet", winners: ["2"], detail: "8 cards drawn" },
      { title: "The Wall", winners: ["1"], detail: "Countered a +2 stack" },
      { title: "First Blood", winners: ["2"], detail: "First out in round 1" },
    ]);
  });

  it("does not count cards a stack author takes back as inflicted on others", () => {
    let s = table("nomercy", [[card(1, "plus2"), card(2, 2)], [card(3, "plus4"), card(4, 1)]]);
    s = apply(s, "0", { type: "play", id: 1 });
    s = apply(s, "1", { type: "play", id: 3 });
    s = apply(s, "0", { type: "draw" });
    expect(s.stats.totals["0"]).toMatchObject({ drawn: 6, inflicted: 0 });
    expect(s.stats.totals["1"].inflicted).toBe(4);
  });

  it("counts successful Roulette flips and credits the player who sent them", () => {
    let s = table("nomercy", [[card(1, "roulette", null), card(2, 9)], [card(3, 8)]], [card(4, 1), card(5, 5, "sun")]);
    s = apply(s, "0", { type: "play", id: 1 });
    s = apply(s, "1", { type: "roulette", color: "lily" });
    s = apply(s, "1", { type: "draw" });
    expect(s.stats.totals["1"].fewestFlips).toBe(0);
    s = apply(s, "1", { type: "draw" });
    expect(s.stats.totals["0"].inflicted).toBe(2);
    s = apply(s, "0", { type: "play", id: 2 });
    expect(matchAwards(s)).toContainEqual({ title: "God's Favourite", winners: ["1"], detail: "Roulette in 2 flips" });
  });

  it("never awards a failed Roulette when the victim goes out", () => {
    let s = table("nomercy", [[card(1, "roulette", null), card(2, 9)], cards(24)]);
    s = apply(s, "0", { type: "play", id: 1 });
    s = apply(s, "1", { type: "roulette", color: "lily" });
    s = apply(s, "1", { type: "draw" });
    expect(s.stats.totals["1"]).toMatchObject({ drawn: 1, fewestFlips: 0 });
    expect(s.stats.firstOut.id).toBe("1");
  });

  it("doesn't mistake hand exchanges for draws", () => {
    let s = table("nomercy", [[card(1, 7), card(2, 0), card(3, 4)], cards(11)]);
    s = apply(s, "0", { type: "play", id: 1, target: "1" });
    s = apply(s, "1", { type: "play", id: 2 });
    for (const t of Object.values(s.stats.totals)) expect(t).toMatchObject({ drawn: 0, inflicted: 0 });
  });

  it("shares ties, counting all Splash victims even though only one shot displays", () => {
    let s = table("extreme", [[card(1, "splash"), card(2, 3)], [card(3, 4)], [card(4, 4)]]);
    const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      s = apply(s, "0", { type: "play", id: 1 });
    } finally {
      random.mockRestore();
    }
    s = apply(s, "1", { type: "play", id: 3 });
    s = apply(s, "2", { type: "play", id: 4 });
    s = apply(s, "0", { type: "play", id: 2 });
    expect(matchAwards(s)).toContainEqual({ title: "Card Magnet", winners: ["1", "2"], detail: "1 card drawn" });
    expect(s.stats.totals["0"].inflicted).toBe(2);
  });

  it("keeps comebacks and penalties between rounds, then resets on rematch", () => {
    let s = table("nomercy", [[card(1, "dump"), ...cards(7).map((c) => ({ ...c, color: "lily" as const }))], [card(2, 4)]]);
    s = apply({ ...s, goal: 200, exposed: "1" }, "0", { type: "catch", who: "1" });
    s = apply(s, "0", { type: "play", id: 1 });
    expect(s.phase).toBe("roundEnd");
    expect(viewFor(s, "0").awards).toBeUndefined();
    s = apply(s, "0", { type: "next" });
    expect(s.stats.totals["0"]).toMatchObject({ roundPeak: 7, comeback: 8, inflicted: 2 });
    s = apply({ ...s, goal: 0, turn: "1", players: [s.players[0], { ...s.players[1], hand: [card(12, 2, s.color)], count: 1 }] }, "1", { type: "play", id: 12 });
    expect(matchAwards(s)).toContainEqual({ title: "Houdini", winners: ["0"], detail: "Won from 8 cards" });
    s = apply(s, "0", { type: "rematch" });
    expect(s.stats.totals["0"]).toMatchObject({ comeback: 0, inflicted: 0 });
    expect(s.stats.totals["1"].drawn).toBe(0);
    expect(viewFor(s, "1").awards).toBeUndefined();
  });
});
