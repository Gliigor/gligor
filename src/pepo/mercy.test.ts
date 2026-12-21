import { describe, expect, it } from "vitest";
import { addPlayer, apply, newGame, viewFor, type GameState } from "./engine";
import { heartbeatInterval, mercyLevel } from "./mercy";

describe("No Mercy warnings", () => {
  it("tracks distance to elimination, including a cleared hand", () => {
    expect([19, 20, 22, 23, 24].map(count => mercyLevel({ count, out: false })))
      .toEqual([undefined, "warning", "warning", "critical", "last"]);
    expect(mercyLevel({ count: 0, out: true })).toBe("out");
  });

  it("gives both seats one shared pulse, then stops on elimination and resets next round", () => {
    let s: GameState = { ...newGame(), mode: "nomercy", goal: 0 };
    for (const id of ["a", "b"]) s = addPlayer(s, { id, name: id, bot: false });
    s = apply(s, "a", { type: "start" });
    const hand = s.draw.slice(0, 23);
    s = {
      ...s, turn: "a", roulette: { victim: "a", color: "sun", flipped: 16 },
      draw: s.draw.slice(23).filter(c => c.color !== "sun"),
      players: [{ ...s.players[0], hand, count: hand.length }, s.players[1]],
    };
    expect(heartbeatInterval({ ...s, mode: "extreme" })).toBe(0);
    expect(heartbeatInterval({ ...s, mode: "classic" })).toBe(0);
    expect(heartbeatInterval({ ...s, phase: "roundEnd" })).toBe(0);
    expect(heartbeatInterval(viewFor(s, "b"))).toBe(960);
    s = apply(s, "a", { type: "draw" });
    expect(heartbeatInterval(viewFor(s, "a"))).toBe(740);
    expect(heartbeatInterval(viewFor(s, "b"))).toBe(740);
    s = apply(s, "a", { type: "draw" });
    expect(heartbeatInterval(s)).toBe(0);
    expect(mercyLevel(s.players[0])).toBe("out");
    s = apply(s, "b", { type: "rematch" });
    expect(mercyLevel(s.players[0])).toBeUndefined();
  });
});
