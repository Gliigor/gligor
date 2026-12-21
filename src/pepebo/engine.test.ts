import { describe, expect, it } from "vitest";
import { GameState, HIDDEN, WILD, addPlayer, apply, judgeDiscard, judgePlay, newGame, pickDiscard, viewFor } from "./engine";
import { botMove } from "./bot";
import { applySocial, cleanChat, emptySocial, withSocial } from "@/games/social";
import { pepebo } from "./def";

/** A two-player table in mid-game with exactly the cards we want. */
function table(opts: {
  stock?: number[];
  hand?: number[];
  discards?: number[][];
  builds?: number[][];
  rivalStock?: number[];
}): GameState {
  let s = newGame();
  s = addPlayer(s, { id: "a", name: "Ann", bot: false });
  s = addPlayer(s, { id: "b", name: "Bob", bot: true });
  return {
    ...s,
    phase: "playing",
    turn: "a",
    turnAt: 1000,
    draw: [5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
    builds: opts.builds ?? [[], [], [], []],
    players: s.players.map((p) =>
      p.id === "a"
        ? { ...p, stock: opts.stock ?? [9, 9, 4], hand: opts.hand ?? [1, 2, 3, 6, 8], discards: opts.discards ?? [[], [], [], []] }
        : { ...p, stock: opts.rivalStock ?? [12, 12, 11], hand: [7, 7, 7, 7, 7], discards: [[], [], [], []] },
    ),
  };
}

describe("pepebo move marks", () => {
  it("calls it a blunder to play a hand card where the stock card fits", () => {
    const s = table({ stock: [9, 1], hand: [1, 2, 3, 6, 8] });
    const next = apply(s, "a", { type: "play", from: "hand", i: 0, to: 0 });
    expect(next.mark?.kind).toBe("blunder");
    expect(next.mark?.at).toEqual({ build: 0 });
  });

  it("does not mark a plain hand play when the stock card can't go there", () => {
    const s = table({ stock: [9, 5], hand: [1, 2, 3, 6, 8] });
    expect(apply(s, "a", { type: "play", from: "hand", i: 0, to: 0 }).mark).toBeNull();
  });

  it("calls a combo onto the stock card great, and a long one brilliant", () => {
    let s = table({ stock: [9, 3], hand: [1, 2, 6, 8, 10] });
    s = apply(s, "a", { type: "play", from: "hand", i: 0, to: 0 }); // 1
    s = apply(s, "a", { type: "play", from: "hand", i: 0, to: 0 }); // 2
    s = apply(s, "a", { type: "play", from: "stock", to: 0 }); // 3
    expect(s.mark?.kind).toBe("great");

    let t = table({ stock: [9, 4], hand: [1, 2, 3, 8, 10] });
    for (let k = 0; k < 3; k++) t = apply(t, "a", { type: "play", from: "hand", i: 0, to: 0 });
    t = apply(t, "a", { type: "play", from: "stock", to: 0 });
    expect(t.mark?.kind).toBe("brilliant");
  });

  it("flags handing the next player their stock card", () => {
    const s = table({ stock: [9, 9], hand: [1, 5, 6, 8, 10], rivalStock: [4, 2] });
    expect(judgePlay(s, "a", { from: "hand", i: 0, to: 0 }, 1)?.kind).toBe("mistake");
  });

  it("calls ending the turn with a playable stock card a blunder", () => {
    const s = table({ stock: [9, 1], hand: [5, 6, 7, 8, 10] });
    expect(judgeDiscard(s, "a", 0, 0)?.kind).toBe("blunder");
    const next = apply(s, "a", { type: "discard", i: 0, to: 0 });
    expect(next.mark).toMatchObject({ kind: "blunder", by: "a", at: { seat: "a" } });
    expect(next.turn).toBe("b");
  });

  it("calls throwing away a wild dubious", () => {
    const s = table({ stock: [9, 9], hand: [WILD, 5, 6, 7, 8] });
    expect(judgeDiscard(s, "a", 0, 0)?.kind).toBe("dubious");
  });
});

describe("pepebo combo replay", () => {
  it("shows guests the public setup and stock card, including what the wild represented", () => {
    let s = table({ stock: [8], hand: [5, WILD, 12], discards: [[6], [], [], []], builds: [[1,2,3,4], [], [], []] });
    for (const from of ["hand", "discard", "hand"] as const) {
      s = apply(s, "a", { type: "play", from, i: 0, to: 0 });
    }
    expect(s.bestCombo).toBeNull();
    s = apply(s, "a", { type: "play", from: "stock", to: 0 });
    const guest = viewFor(s, "b");
    expect(guest.phase).toBe("over");
    expect(guest.players[0].hand).toEqual([HIDDEN]);
    expect(guest.turnPlays).toEqual([
      { card: 5, value: 5, from: "hand", to: 0 },
      { card: 6, value: 6, from: "discard", to: 0 },
      { card: WILD, value: 7, from: "hand", to: 0 },
      { card: 8, value: 8, from: "stock", to: 0 },
    ]);
    expect(guest.bestCombo).toEqual({ by: "a", plays: guest.turnPlays });
    expect(apply(s, "b", { type: "rematch" })).toMatchObject({ bestCombo: null, turnPlays: [] });
  });

  it("keeps completed piles and separates combos within a turn, even across a refill", () => {
    let s = table({ stock: [5, 3, WILD], hand: [11, 1, 2, 4], builds: [[1,2,3,4,5,6,7,8,9,10], [], [], []] });
    for (const from of ["hand", "stock", "hand", "hand", "stock", "hand", "stock"] as const) {
      s = apply(s, "a", { type: "play", from, i: 0, to: 0 });
    }
    expect(s.turnPlays.map((p) => p.value)).toEqual([11, 12, 1, 2, 3, 4, 5]);
    expect(s.bestCombo?.plays.map((p) => p.card)).toEqual([1, 2, 3]);
  });

  it("starts each turn fresh without losing the previous player's record", () => {
    let s = table({ stock: [8, 2], hand: [1, 3, 10], rivalStock: [4] });
    s = apply(s, "a", { type: "play", from: "hand", i: 0, to: 2 });
    s = apply(s, "a", { type: "play", from: "stock", to: 2 });
    s = apply(s, "a", { type: "play", from: "hand", i: 0, to: 2 });
    const next = apply(s, "a", { type: "timeout" });
    expect(next.turnPlays).toEqual([]);
    expect(apply(s, "a", { type: "discard", i: 0, to: 1 }).turnPlays).toEqual([]);
    const end = apply(next, "b", { type: "play", from: "stock", to: 2 });
    expect(end.bestCombo).toEqual({ by: "a", plays: s.turnPlays.slice(0, 2) });
    expect(end.winner).toBe("b");
  });
});

describe("pepebo turn clock", () => {
  it("restarts the clock on every new turn", () => {
    const s = table({ stock: [9, 9], hand: [5, 6, 7, 8, 10] });
    const next = apply(s, "a", { type: "discard", i: 0, to: 0 });
    expect(next.turnAt).not.toBe(s.turnAt);
    expect(typeof next.turnAt).toBe("number");
  });

  it("discards a card and passes the turn on a timeout", () => {
    const s = table({ stock: [9, 9], hand: [5, 6, 7, 8, 10] });
    const next = apply(s, "a", { type: "timeout" });
    const ann = next.players.find((p) => p.id === "a")!;
    expect(next.turn).toBe("b");
    expect(ann.hand.length).toBe(4);
    expect(ann.discards.flat().length).toBe(1);
    expect(next.mark?.kind).toBe("timeout");
    expect(next.log.some((l) => l.text.includes("ran out of time"))).toBe(true);
  });

  it("never throws a wild away on a timeout when there is a number to throw", () => {
    expect(pickDiscard([WILD, 7, WILD], [[], [], [], []]).i).toBe(1);
  });

  it("only lets the player to move time out", () => {
    const s = table({});
    expect(() => apply(s, "b", { type: "timeout" })).toThrow();
  });

  it("is wired up as the network turn limit", () => {
    const s = { ...table({}), social: emptySocial() };
    const ms = pepebo.turnLimit!.ms;
    expect(typeof ms === "function" ? ms(s) : ms).toBe(45_000);
    expect(pepebo.turnLimit?.since(s)).toBe(1000);
    expect(pepebo.turnLimit?.timeout(s, "a")).toEqual({ type: "timeout" });
  });

  it("lets the host set or switch off the turn clock in the lobby", () => {
    let s = newGame();
    s = apply(s, "a", { type: "config", timer: 60 });
    expect(s.timer).toBe(60);
    expect(s.stockSize).toBe(20);
    expect(() => apply(s, "a", { type: "config", timer: 7 })).toThrow();
    s = apply(s, "a", { type: "config", timer: 0 });
    const off = { ...table({}), timer: 0, social: emptySocial() };
    expect(pepebo.turnLimit?.since(off)).toBeNull();
    const ms = pepebo.turnLimit!.ms;
    expect(typeof ms === "function" ? ms({ ...off, timer: 90 }) : ms).toBe(90_000);
    expect(s.timer).toBe(0);
  });
});

describe("pepebo bots", () => {
  it("play whole games against each other without errors", () => {
    for (let g = 0; g < 25; g++) {
      let s = newGame();
      s = addPlayer(s, { id: "a", name: "A", bot: true });
      s = addPlayer(s, { id: "b", name: "B", bot: true });
      s = addPlayer(s, { id: "c", name: "C", bot: true });
      s = apply(s, "a", { type: "config", stock: 10 });
      s = apply(s, "a", { type: "start" });
      let moves = 0;
      while (s.phase === "playing" && moves < 5000) {
        s = apply(s, s.turn!, botMove(s, s.turn!));
        moves++;
      }
      expect(s.phase).toBe("over");
    }
  });
});

describe("table talk", () => {
  const players = [
    { id: "a", name: "Ann", bot: false, online: true },
    { id: "b", name: "Bob", bot: false, online: true },
  ];

  it("cleans chat lines", () => {
    expect(cleanChat("  hi\n\tthere  ")).toBe("hi there");
    expect(cleanChat("x".repeat(500)).length).toBe(200);
  });

  it("adds chat and claps, and refuses strangers and empty lines", () => {
    let social = applySocial(emptySocial(), players, "a", { type: "chat", text: "gg" }, 1);
    social = applySocial(social, players, "b", { type: "cheer", kind: "clap", for: "a" }, 2);
    expect(social.chat).toHaveLength(1);
    expect(social.cheers[0]).toMatchObject({ by: "b", for: "a", kind: "clap" });
    expect(() => applySocial(social, players, "z", { type: "chat", text: "hi" })).toThrow();
    expect(() => applySocial(social, players, "a", { type: "chat", text: "   " })).toThrow();
  });

  it("slows down chat spam", () => {
    let social = emptySocial();
    for (let i = 0; i < 4; i++) social = applySocial(social, players, "a", { type: "chat", text: `m${i}` }, 100 + i);
    expect(() => applySocial(social, players, "a", { type: "chat", text: "more" }, 200)).toThrow();
    expect(applySocial(social, players, "a", { type: "chat", text: "later" }, 9000).chat).toHaveLength(5);
  });

  it("keeps chat through game moves and in every player's view", () => {
    const def = withSocial({
      ...pepebo,
    });
    let s = def.create();
    s = def.addPlayer(s, { id: "a", name: "Ann", bot: false });
    s = def.addPlayer(s, { id: "b", name: "Bob", bot: true });
    s = def.apply(s, "a", { type: "chat", text: "hello" });
    s = def.apply(s, "a", { type: "start" });
    expect(s.social.chat[0].text).toBe("hello");
    expect(def.viewFor(s, "b").social.chat).toHaveLength(1);
  });
});
