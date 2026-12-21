import { describe, expect, it } from "vitest";
import { addPlayer, apply, canPlay, Card, GameState, Mode, newGame, viewFor } from "./engine";
import { botMove, safeMove } from "./bot";

const card = (id: number, kind: Card["kind"], color: Card["color"] = "lily"): Card => ({ id, kind, color });
const ones = (n: number, start = 100) => Array.from({ length: n }, (_, i) => card(start + i, 1, "sun"));

function table(hands: Card[][], draw: Card[], mode: Mode = "nomercy"): GameState {
  const ready = hands.reduce((s, _, i) => addPlayer(s, { id: String(i), name: `Frog ${i}`, bot: true }), newGame());
  const s = apply({ ...ready, mode, goal: 0 }, "0", { type: "start" });
  return {
    ...s, draw, deckLeft: draw.length, discard: [card(99, 5)], color: "lily", turn: "0",
    players: s.players.map((p, i) => ({ ...p, hand: hands[i], count: hands[i].length })),
  };
}

describe("Final draw cards", () => {
  it("keeps a last +4 open, rejects lower counters and scores the cards actually taken", () => {
    const low = card(2, "plus2");
    const draw = [card(5, 3), card(6, "hop"), card(7, "wild10", null), card(8, 0)];
    let s = table([[card(1, "plus4")], [low, card(3, 4)], [card(4, 5)]], draw);
    s = apply(s, "0", { type: "play", id: 1 });
    expect(s).toMatchObject({ phase: "playing", turn: "1", stack: { total: 4, min: 4 }, winner: null, roundWinner: null });
    expect(viewFor(s, "1").awards).toBeUndefined();
    expect(canPlay(s, low)).toBe(false);
    expect(() => apply(s, "1", { type: "play", id: 2 })).toThrow(/\+4 or more/);
    s = apply(s, "1", { type: "draw" });
    expect(s).toMatchObject({ phase: "over", stack: null, turn: null, winner: "0", roundWinner: "0" });
    expect(s.players[1].count).toBe(6);
    expect(s.players[0].score).toBe(24 + 5 + 73);
    expect(s.stats.totals["0"].inflicted).toBe(4);
  });

  it("honours finish order across equal counters, even when it differs from seat order", () => {
    const start = table([[card(1, "plus4", "sun")], [card(2, 5)], [card(3, "plus4")]], ones(8));
    let s = apply({ ...start, turn: "2" }, "2", { type: "play", id: 3 });
    s = apply(s, "0", { type: "play", id: 1 });
    expect(s).toMatchObject({ turn: "1", stack: { total: 8, min: 4 }, winner: null });
    s = apply(s, "1", { type: "draw" });
    expect(s.winner).toBe("2");
    expect(s.players[2].score).toBe(13);
  });

  it("returns a +4 and +6 to the empty player and continues after they take ten", () => {
    let s = table([[card(1, "plus4")], [card(2, "wild6", null), card(3, 8), card(4, 9)]], ones(10));
    s = apply(s, "0", { type: "play", id: 1 });
    s = apply(s, "1", { type: "play", id: 2, color: "sun" });
    expect(s).toMatchObject({ turn: "0", stack: { total: 10, min: 6 }, winner: null });
    expect(botMove(s, "0")).toEqual({ type: "draw" });
    expect(safeMove(s, "0")).toEqual({ type: "draw" });
    s = apply(s, "0", safeMove(s, "0"));
    expect(s.players[0].count).toBe(10);
    expect(s).toMatchObject({ phase: "playing", stack: null, turn: "1", roundWinner: null });
  });

  it("awards the second finisher when a bot counters on its last card and the first draws", () => {
    let s = table([[card(1, "plus4")], [card(2, "wild6", null)]], ones(10));
    s = apply(s, "0", botMove(s, "0"));
    s = apply(s, "1", botMove(s, "1"));
    expect(s.turn).toBe("0");
    s = apply(s, "0", botMove(s, "0"));
    expect(s.winner).toBe("1");
    expect(s.players[1].score).toBe(10);
  });

  it("reverses the pending stack on a last Pepe Swirl +4", () => {
    let s = table([[card(1, "plus4")], [card(2, "wildswirl4", null)], [card(3, 4)]], ones(8));
    s = apply(s, "0", { type: "play", id: 1 });
    s = apply(s, "1", { type: "play", id: 2, color: "dusk" });
    expect(s).toMatchObject({ turn: "0", dir: -1, color: "dusk", stack: { total: 8 }, winner: null });
    s = apply(s, "0", { type: "draw" });
    expect(s.winner).toBe("1");
    expect(s.players[1].score).toBe(12);
  });

  it("handles a knockout before deciding the winner and scores only once", () => {
    let s = table([[card(1, "plus2")], ones(23, 200)], ones(2));
    s = apply(s, "0", { type: "play", id: 1 });
    s = apply(s, "1", { type: "draw" });
    expect(s.players[1].out).toBe(true);
    expect(s.winner).toBe("0");
    expect(s.log.filter((entry) => entry.text.includes("scores"))).toHaveLength(1);
  });

  it("does not mistake an eliminated finisher's cleared hand for a winning hand", () => {
    let s = table([[card(1, "wild10", null)], [card(2, "wild10", null), card(4, 1)], [card(3, "wild10", null), card(5, 1)]], ones(30));
    for (let i = 0; i < 3; i++) s = apply(s, String(i), { type: "play", id: i + 1, color: "lily" });
    s = apply(s, "0", { type: "draw" });
    expect(s.players[0].out).toBe(true);
    expect(s).toMatchObject({ phase: "playing", turn: "1", stack: null, roundWinner: null });
  });

  it("settles a short payment when only the previous discard can be drawn", () => {
    let s = table([[card(1, "plus4")], [card(2, 1)]], []);
    s = apply(s, "0", { type: "play", id: 1 });
    s = apply(s, "1", { type: "draw" });
    expect(s.took.n).toBe(1);
    expect(s.players[0].score).toBe(6);
    expect(s.winner).toBe("0");
  });

  it("resolves the stack even when no cards can be drawn or recycled", () => {
    let s = table([[card(1, "plus4")], [card(2, 9)]], []);
    s = apply(s, "0", { type: "play", id: 1 });
    s = apply({ ...s, discard: s.discard.slice(-1) }, "1", { type: "draw" });
    expect(s).toMatchObject({ winner: "0", stack: null, took: { n: 0 } });
    expect(s.players[0].score).toBe(9);
  });

  it.each(["classic", "extreme"] as const)("still wins immediately in %s", (mode) => {
    const s = table([[card(1, "wild4", null)], [card(2, 9)]], ones(4), mode);
    const end = apply(s, "0", { type: "play", id: 1, color: "sun" });
    expect(end).toMatchObject({ winner: "0", phase: "over", stack: null });
    expect(end.players[0].score).toBe(9);
  });
});
