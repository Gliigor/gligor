import { describe, expect, it } from "vitest";
import { botMove, safeMove } from "./bot";
import { peperoll } from "./def";
import { CATS, MAX_PLAYERS, addPlayer, apply, duelRevealed, filled, newGame, options, toMove, total, viewFor } from "./engine";

function duel(n = 2) {
  let s = newGame();
  for (let i = 0; i < n; i++) {
    s = addPlayer(s, { id: String(i), name: String(i), bot: i > 1 });
  }
  s = apply(s, "0", { type: "config", mode: "duel" });
  return apply(s, "0", { type: "start" });
}

describe("same dice duel", () => {
  it("keeps classic as the default and reserves setup and next round for the host", () => {
    expect(newGame().mode).toBe("classic");
    expect(peperoll.hostOnly).toEqual(expect.arrayContaining(["config", "start", "next"]));
    const s = duel();
    expect(() => apply(s, "0", { type: "config", mode: "classic" })).toThrow(/lobby/);
    expect(() => apply(s, "0", { type: "next" })).toThrow(/lock/);
    expect(() => apply(s, "outsider", { type: "roll" })).toThrow(/table/);
  });

  it("uses the same face per position and attempt across different holds and play orders", () => {
    let s = duel();
    const [open, second, third] = s.duel!.draws;
    expect(viewFor(s, "0").dice).toEqual(open);
    expect(viewFor(s, "1").dice).toEqual(open);
    s = apply(s, "1", { type: "hold", i: 1 });
    s = apply(s, "1", { type: "roll" });
    s = apply(s, "1", { type: "roll" });
    expect(viewFor(s, "1").dice).toEqual([third[0], open[1], ...third.slice(2)]);
    expect(() => apply(s, "1", { type: "roll" })).toThrow(/No rolls/);
    expect(viewFor(s, "0").rolls).toBe(1);
    s = apply(s, "0", { type: "hold", i: 0 });
    s = apply(s, "0", { type: "roll" });
    expect(viewFor(s, "0").dice).toEqual([open[0], ...second.slice(1)]);
    s = apply(s, "0", { type: "roll" });
    expect(viewFor(s, "0").dice).toEqual([open[0], ...third.slice(1)]);
  });

  it("reveals no other hand, score, or unused rolls before all seats lock in", () => {
    let s = duel();
    const before = viewFor(s, "1");
    s = apply(s, "0", { type: "hold", i: 2 });
    s = apply(s, "0", { type: "roll" });
    expect(viewFor(s, "1")).toEqual(before);
    s = apply(s, "0", { type: "score", cat: "chance" });
    const guest = viewFor(s, "1");
    expect(guest.duel!.draws).toEqual([]);
    expect(guest.duel!.hands.map((h) => h.id)).toEqual(["1"]);
    expect(guest.duel!.picks).toEqual([{ id: "0" }]);
    expect(guest.players[0].card).toEqual({});
    expect(guest.log).toEqual([]);
    expect(toMove(viewFor(s, "0"))).toBeNull();
    expect(toMove(guest)).toBe("1");
    expect(() => apply(s, "0", { type: "roll" })).toThrow(/already locked/);
    s = apply(s, "1", { type: "score", cat: "chance" });
    expect(duelRevealed(s)).toBe(true);
    expect(toMove(s)).toBeNull();
    expect(viewFor(s, "1").duel!.hands[0].throws[1].rolled[2]).toBe(false);
    expect(viewFor(s, "1").duel!.picks[0].box!.cat).toBe("chance");
    expect(viewFor(s, "1").duel!.draws).toEqual([]);
    expect(s.players.every((p) => filled(p) === 1)).toBe(true);
    s = apply(s, "0", { type: "next" });
    expect(s.round).toBe(2);
    expect(() => apply(s, "0", { type: "score", cat: "chance" })).toThrow(/already filled/);
  });

  it("resolves exact ties and resets every seat for a fresh duel", () => {
    let s = duel();
    for (const cat of ["chance", "sixes", "full"] as const) {
      for (const id of ["1", "0"]) s = apply(s, id, { type: "score", cat });
      if (s.phase !== "over") s = apply(s, "0", { type: "next" });
    }
    expect(s.phase).toBe("over");
    expect(s.winners).toEqual(["0", "1"]);
    const last = viewFor(s, "0").roll.seq;
    s = apply(s, "0", { type: "rematch" });
    expect(viewFor(s, "0").roll.seq).toBeGreaterThan(last);
    expect(s.duel!.picks).toEqual([]);
    expect(s.round).toBe(1);
    expect(s.players.every((p) => total(p) === 0)).toBe(true);
  });

  it("lets bots and an offline seat finish all three rounds alongside a human", () => {
    let s = duel(MAX_PLAYERS);
    s.players[1].online = false;
    for (let round = 1; round <= 3; round++) {
      let moves = 0;
      while (toMove(s) !== "0" && moves++ < 120) {
        const id = toMove(s)!;
        s = apply(s, id, id === "1" ? safeMove(s, id) : botMove(s, id));
      }
      expect(toMove(s)).toBe("0");
      const me = viewFor(s, "0");
      const legal = options(me.players[0], me.dice);
      s = apply(s, "0", { type: "score", cat: CATS.find((c) => legal[c] !== undefined)! });
      if (round < 3) s = apply(s, "0", { type: "next" });
    }
    expect(s.phase).toBe("over");
    expect(s.players.every((p) => filled(p) === 3)).toBe(true);
    expect(s.winners.length).toBeGreaterThan(0);
  });
});
