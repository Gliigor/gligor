import { describe, expect, it } from "vitest";
import { Card, GameState, sortHand, addPlayer, apply, canPlay, fullDeck, newGame, viewFor } from "./engine";
import { botMove, safeMove } from "./bot";

const table = (n: number, extreme: boolean, goal = 200): GameState => {
  let s = { ...newGame(), extreme, goal };
  for (let i = 0; i < n; i++) s = addPlayer(s, { id: `p${i}`, name: `P${i}`, bot: true });
  return apply(s, "p0", { type: "start" });
};

const cardsInPlay = (s: GameState) => s.draw.length + s.discard.length + s.players.reduce((a, p) => a + p.hand.length, 0);

describe("pepo", () => {
  it("builds a 108-card classic deck and a 112-card Extreme deck", () => {
    expect(fullDeck(false)).toHaveLength(108);
    expect(fullDeck(true)).toHaveLength(112);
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

  it("lets anyone catch a player who forgot to shout Pepo", () => {
    let s = table(2, false);
    const hand: Card[] = [
      { id: 501, color: s.color, kind: 9 },
      { id: 502, color: "dusk", kind: 3 },
    ];
    s = { ...s, turn: "p0", players: s.players.map((p) => (p.id === "p0" ? { ...p, hand, count: 2, called: false } : p)) };
    s = apply(s, "p0", { type: "play", id: 501 });
    expect(s.exposed).toBe("p0");
    s = apply(s, "p1", { type: "catch", who: "p0" });
    expect(s.players[0].hand).toHaveLength(3);
    expect(s.exposed).toBeNull();
  });

  for (const extreme of [false, true]) {
    it(`bots finish whole games (${extreme ? "Extreme" : "classic"}) without losing cards`, () => {
      for (let g = 0; g < 150; g++) {
        let s = table(2 + (g % 5), extreme);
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
