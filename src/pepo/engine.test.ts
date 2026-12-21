import { describe, expect, it } from "vitest";
import { Card, GameState, MERCY, Mode, sortHand, addPlayer, apply, canPlay, fullDeck, newGame, viewFor } from "./engine";
import { botMove, safeMove } from "./bot";

const table = (n: number, extreme: boolean | Mode, goal = 200): GameState => {
  const mode: Mode = extreme === true ? "extreme" : extreme === false ? "classic" : extreme;
  let s = { ...newGame(), mode, goal };
  for (let i = 0; i < n; i++) s = addPlayer(s, { id: `p${i}`, name: `P${i}`, bot: true });
  return apply(s, "p0", { type: "start" });
};

const cardsInPlay = (s: GameState) => s.draw.length + s.discard.length + s.players.reduce((a, p) => a + p.hand.length, 0);

describe("pepo", () => {
  it("builds a 108-card classic deck, a 112-card Extreme deck and a 168-card No Mercy deck", () => {
    expect(fullDeck("classic")).toHaveLength(108);
    expect(fullDeck("extreme")).toHaveLength(112);
    expect(fullDeck("nomercy")).toHaveLength(168);
  });

  it("deals seven each and starts on a number", () => {
    const s = table(4, false);
    expect(s.players.every((p) => p.hand.length === 7)).toBe(true);
    expect(typeof s.discard[0].kind).toBe("number");
  });

  it("only lets matching cards go down", () => {
    const s = { ...table(2, false), color: "lily" as const, discard: [{ id: 999, color: "lily" as const, kind: 5 }] };
    const ok: Card = { id: 1, color: "sun", kind: 5 };
    const bad: Card = { id: 2, color: "sun", kind: 6 };
    expect(canPlay(s, ok)).toBe(true);
    expect(canPlay(s, bad)).toBe(false);
    expect(canPlay(s, { id: 3, color: null, kind: "wild" })).toBe(true);
  });

  it("hides other hands", () => {
    const s = table(3, true);
    const v = viewFor(s, "p1");
    expect(v.players[1].hand).toHaveLength(7);
    expect(v.players[0].hand).toHaveLength(0);
    expect(v.players[0].count).toBe(7);
    expect(v.draw).toHaveLength(0);
  });

  it.each(["classic", "extreme", "nomercy"] as const)("scores an ordinary win at face value, 20 and 50 (%s)", (mode) => {
    const s = table(2, mode);
    const hand: Card[] = [
      { id: 1, color: "sun", kind: 6 },
      { id: 2, color: "lotus", kind: "hop" },
      { id: 3, color: null, kind: mode === "nomercy" ? "wild6" : "wild4" },
    ];
    const players = [
      { ...s.players[0], hand: [{ id: 4, color: s.color, kind: 9 }], count: 1 },
      { ...s.players[1], hand, count: hand.length },
    ];
    const end = apply({ ...s, turn: "p0", players }, "p0", { type: "play", id: 4 });
    expect(end.players.map((p) => p.score)).toEqual([76, 0]);
  });

  it.each(["classic", "extreme"] as const)("allows a catch after Hop only until the next move (%s)", (mode) => {
    let s = table(2, mode);
    const hand: Card[] = [
      { id: 501, color: s.color, kind: "hop" },
      { id: 502, color: "dusk", kind: 3 },
    ];
    s = { ...s, turn: "p0", players: s.players.map((p) => (p.id === "p0" ? { ...p, hand, count: 2, called: false } : p)) };
    s = apply(s, "p0", { type: "play", id: 501 });
    expect(s.exposed).toBe("p0");
    const caught = apply(s, "p1", { type: "catch", who: "p0" });
    expect(caught.players[0].hand).toHaveLength(3);
    expect(caught.exposed).toBeNull();
    const drawn = apply(s, "p0", { type: "draw" });
    expect(drawn.exposed).toBeNull();
  });

  for (const mode of ["classic", "extreme", "nomercy"] as Mode[]) {
    it(`bots finish whole games (${mode}) without losing cards`, () => {
      for (let g = 0; g < 150; g++) {
        let s = table(2 + (g % 5), mode);
        const total = cardsInPlay(s);
        for (let step = 0; step < 6000 && s.phase !== "over"; step++) {
          if (s.phase === "roundEnd") {
            s = apply(s, "p0", { type: "next" });
            continue;
          }
          const pid = s.turn!;
          try {
            s = apply(s, pid, botMove(s, pid));
          } catch {
            s = apply(s, pid, safeMove(s, pid));
          }
          if (s.phase === "playing") expect(cardsInPlay(s)).toBe(total);
        }
        expect(s.phase).toBe("over");
      }
    });
  }
});

describe("sortHand", () => {
  it("sorts colour by colour, numbers ascending with that colour's boosts after them, Pepes last", () => {
    const hand: Card[] = [
      { id: 1, color: null, kind: "wild4" },
      { id: 2, color: "sun", kind: 3 },
      { id: 3, color: "lily", kind: "plus2" },
      { id: 4, color: "lily", kind: 9 },
      { id: 5, color: null, kind: "wild" },
      { id: 6, color: "lily", kind: 0 },
      { id: 7, color: "dusk", kind: "hop" },
      { id: 8, color: "sun", kind: 1 },
      { id: 9, color: "lotus", kind: 5 },
    ];
    expect(sortHand(hand).map((c) => c.id)).toEqual([6, 4, 3, 9, 8, 2, 7, 5, 1]);
  });
});

describe("No Mercy", () => {
  const withHands = (s: GameState, hands: Record<string, Card[]>): GameState => ({
    ...s,
    players: s.players.map((p) => (hands[p.id] ? { ...p, hand: hands[p.id], count: hands[p.id].length } : p)),
  });
  const c = (id: number, color: Card["color"], kind: Card["kind"]): Card => ({ id, color, kind });
  const filler = (from: number, n: number): Card[] => Array.from({ length: n }, (_, i) => c(from + i, "dusk", (i % 9) + 1));
  const base = (n = 3): GameState => ({ ...table(n, "nomercy"), turn: "p0", dir: 1, color: "lily", discard: [c(900, "lily", 5)] });

  it("closes the catch window when the same player draws after Hop All", () => {
    let s = withHands(base(), { p0: [c(1, "lily", "hopall"), c(2, "dusk", 1)] });
    s = { ...s, draw: [c(3, "lotus", 6), c(4, "sun", 4), c(5, "lily", 3)] };
    s = apply(s, "p0", { type: "play", id: 1 });
    expect(s.exposed).toBe("p0");
    s = apply(s, "p0", { type: "draw" });
    expect(s.drew).toBe(true);
    // A late penalty would bury the only card the player is allowed to play.
    expect(() => apply(s, "p1", { type: "catch", who: "p0" })).toThrow(/Too late/);
    s = apply(s, "p0", { type: "play", id: 5 });
    expect(s.turn).toBe("p1");
    expect(s.exposed).toBe("p0");
  });

  it.each([0, 7])("prevents a catch after a %i gives the player a larger hand", (kind) => {
    let s = withHands(base(), { p0: [c(1, "lily", kind), c(2, "dusk", 1)], p2: filler(300, MERCY - 1) });
    s = apply(s, "p0", { type: "play", id: 1, target: "p2" });
    expect(s.players[0].count).toBe(MERCY - 1);
    expect(s.exposed).toBeNull();
    expect(() => apply(s, "p1", { type: "catch", who: "p0" })).toThrow(/Too late/);
  });

  it("stacks draw cards (equal or higher) and makes the next player take the total", () => {
    let s = withHands(base(), { p0: [c(1, "lily", "plus2"), ...filler(100, 3)], p1: [c(2, null, "wild6"), c(3, "sun", "plus2"), ...filler(200, 3)] });
    s = apply(s, "p0", { type: "play", id: 1 });
    expect(s.stack).toEqual({ total: 2, min: 2 });
    expect(s.turn).toBe("p1");
    s = apply(s, "p1", { type: "play", id: 2, color: "sun" });
    expect(s.stack).toEqual({ total: 8, min: 6 });
    // p2 has nothing to stack and takes all 8 in one go
    const before = s.players[2].hand.length;
    s = apply(s, "p2", { type: "draw" });
    expect(s.players[2].hand.length).toBe(before + 8);
    expect(s.stack).toBeNull();
    expect(s.turn).toBe("p0");
  });

  it("won't let a smaller draw card go on a bigger one", () => {
    let s = withHands(base(), { p0: [c(1, null, "wild6"), ...filler(100, 3)], p1: [c(2, "lily", "plus4"), ...filler(200, 3)] });
    s = apply(s, "p0", { type: "play", id: 1, color: "lily" });
    expect(() => apply(s, "p1", { type: "play", id: 2 })).toThrow(/\+6 or more/);
  });

  it("digs one card per click until one fits, then that card must be played", () => {
    let s = withHands(base(2), { p0: filler(100, 4), p1: filler(200, 4) });
    s = { ...s, color: "lily", discard: [c(900, "lily", "hop")] };
    s = { ...s, draw: [c(50, "lily", 3), c(51, "sun", 4), c(52, "lotus", 6)] }; // drawn from the end
    expect(() => apply(s, "p0", { type: "pass" })).toThrow(/No passing/);
    s = apply(s, "p0", { type: "draw" });
    expect(s.turn).toBe("p0");
    expect(s.drew).toBe(false);
    s = apply(s, "p0", { type: "draw" });
    expect(s.drew).toBe(false);
    s = apply(s, "p0", { type: "draw" });
    expect(s.drew).toBe(true);
    expect(() => apply(s, "p0", { type: "draw" })).toThrow(/play it/);
    s = apply(s, "p0", { type: "play", id: 50 });
    expect(s.turn).toBe("p1");
  });

  it("Pepe Roulette: the next player picks a colour and turns cards over one by one", () => {
    let s = withHands(base(2), { p0: [c(1, null, "roulette"), c(2, "dusk", 1)], p1: filler(200, 3) });
    s = { ...s, draw: [c(60, "sun", 2), c(61, null, "wild6"), c(62, "lotus", 7)] };
    s = apply(s, "p0", { type: "play", id: 1 });
    expect(s.roulette).toEqual({ victim: "p1", color: null, flipped: 0 });
    expect(() => apply(s, "p1", { type: "draw" })).toThrow(/colour first/);
    expect(s.exposed).toBe("p0");
    s = apply(s, "p1", { type: "roulette", color: "sun" });
    expect(s.exposed).toBeNull();
    s = apply(s, "p1", { type: "draw" }); // lotus 7
    s = apply(s, "p1", { type: "draw" }); // a Pepe doesn't count
    expect(s.roulette?.flipped).toBe(2);
    s = apply(s, "p1", { type: "draw" }); // sun 2
    expect(s.roulette).toBeNull();
    expect(s.color).toBe("sun");
    expect(s.players[1].hand).toHaveLength(6);
    expect(s.turn).toBe("p0");
  });

  it("7 swaps hands with a chosen player and 0 passes every hand on", () => {
    let s = withHands(base(3), { p0: [c(1, "lily", 7), c(2, "lily", 0), c(3, "sun", 3)], p1: filler(200, 5), p2: filler(300, 2) });
    expect(() => apply(s, "p0", { type: "play", id: 1 })).toThrow(/swap/);
    s = apply(s, "p0", { type: "play", id: 1, target: "p2" });
    expect(s.players[0].hand.map((x) => x.id)).toEqual([300, 301]);
    expect(s.players[2].hand.map((x) => x.id)).toEqual([2, 3]);

    let t = withHands(base(3), { p0: [c(2, "lily", 0), c(3, "sun", 3)], p1: filler(200, 5), p2: filler(300, 2) });
    t = apply(t, "p0", { type: "play", id: 2 });
    expect(t.players[1].hand.map((x) => x.id)).toEqual([3]);
    expect(t.players[2].hand).toHaveLength(5);
    expect(t.players[0].hand).toHaveLength(2);
  });

  it("Dump All throws away every card of that colour; Hop All lets you go again", () => {
    let s = withHands(base(3), { p0: [c(1, "lily", "dump"), c(2, "lily", 4), c(3, "lily", 8), c(4, "sun", 1), c(5, "lily", "hopall")], p1: filler(200, 3), p2: filler(300, 3) });
    s = apply(s, "p0", { type: "play", id: 5 });
    expect(s.turn).toBe("p0");
    s = apply(s, "p0", { type: "play", id: 1 });
    expect(s.players[0].hand.map((x) => x.id)).toEqual([4]);
    expect(s.discard.slice(-3).map((x) => x.id)).toEqual([2, 3, 1]);
  });

  it("adds knockout points to the last frog's previous score and ends the match at the exact goal", () => {
    let s = withHands(base(2), { p0: [c(1, "lily", 3)], p1: [c(2, "sun", 5), c(3, "sun", "hop")] });
    s = apply(s, "p0", { type: "play", id: 1 });
    expect(s.players[0].score).toBe(25);
    s = apply(s, "p0", { type: "next" });
    // The 23 number cards are worth 105. The last two cards add 20 and 50.
    s = withHands({ ...s, turn: "p0", color: "lily", draw: [c(4, "sun", "hop"), c(5, null, "wild6")] }, {
      p0: [c(6, "lily", "plus2"), c(7, null, "wild10")],
      p1: filler(200, MERCY - 2),
    });
    const total = cardsInPlay(s);
    s = apply(s, "p0", { type: "play", id: 6 });
    s = apply(s, "p1", { type: "draw" });
    expect(s.players[1]).toMatchObject({ out: true, hand: [], count: 0, score: 0 });
    expect(cardsInPlay(s)).toBe(total);
    expect(s.players[0].score).toBe(200);
    expect(s).toMatchObject({ phase: "over", roundWinner: "p0", winner: "p0" });
    expect(s.log.some((entry) => entry.text.includes("last frog standing and scores 175!"))).toBe(true);
    s = apply(s, "p0", { type: "rematch" });
    expect(s.players[0].score).toBe(0);
    expect(s.knockoutPoints).toBeUndefined();
  });

  it("keeps knockout points private and counts each hand once alongside the remaining opponents", () => {
    let s = withHands({ ...base(4), draw: [c(20, "sun", 3), c(21, "sun", 4), c(22, "sun", 1), c(23, "sun", 2)] }, {
      p0: [c(1, "lily", "plus2"), c(2, "lily", 9)],
      p1: filler(200, MERCY - 2),
      p2: [c(3, "lily", "plus2"), c(4, "sun", 4), c(5, null, "wild6")],
      p3: filler(300, MERCY - 1),
    });
    s = apply(s, "p0", { type: "play", id: 1 });
    s = apply(s, "p1", { type: "draw" });
    s = apply(s, "p2", { type: "play", id: 3 });
    s = apply(s, "p3", { type: "draw" });
    expect(s.phase).toBe("playing");
    expect(s.players.map((p) => p.score)).toEqual([0, 0, 0, 0]);
    expect(viewFor(s, "p2").knockoutPoints).toBeUndefined();
    s = apply(s, "p0", { type: "play", id: 2 });
    // 108 at the first knockout, 118 at the second, 54 still held by P2.
    expect(s.players.map((p) => p.score)).toEqual([280, 0, 0, 0]);
  });

  it("does not award knockout points again on the next deal", () => {
    let s = withHands({ ...base(2), discard: [c(1, "lily", "hop")], draw: [c(2, "sun", 4)] }, {
      p0: filler(200, MERCY - 1),
      p1: [c(3, "sun", 9)],
    });
    s = apply(s, "p0", { type: "draw" });
    expect(s.phase).toBe("roundEnd");
    expect(s.players[1].score).toBe(115);
    s = apply(s, "p0", { type: "next" });
    s = withHands({ ...s, turn: "p1" }, { p0: [c(5, "sun", 4)], p1: [c(6, s.color, 1)] });
    s = apply(s, "p1", { type: "play", id: 6 });
    expect(s.players[1].score).toBe(119);
  });
});
