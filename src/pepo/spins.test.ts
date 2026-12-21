import { describe, expect, it } from "vitest";
import { addPlayer, apply, newGame, viewFor, type GameState } from "./engine";
import { spinsSince } from "./wheel";

function table(): GameState {
  let s = newGame();
  for (const id of ["host", "drawer", "guest"]) s = addPlayer(s, { id, name: id, bot: false });
  return {
    ...s, phase: "playing", mode: "nomercy", turn: "drawer",
    roulette: { color: "dusk", victim: "drawer", flipped: 0 },
    took: { by: "guest", n: 2, seq: 8 },
    draw: [
      { id: 1, color: "dusk", kind: 8 },
      { id: 2, color: null, kind: "wild6" },
      { id: 3, color: "sun", kind: 2 },
    ],
  };
}

describe("Roulette spins on all screens", () => {
  it("reconstructs skipped draws from the flip count and preserves private misses", () => {
    let s = table();
    for (let i = 0; i < 3; i++) s = apply(s, "drawer", { type: "draw" });
    expect(s.roulette).toBeNull();
    for (const viewer of ["host", "guest", "drawer"]) {
      const v = viewFor(s, viewer);
      const spins = spinsSince(v, viewer, 0);
      expect(spins.map((x) => x.seq)).toEqual([9, 10, 11]);
      expect(spins.map((x) => x.flipped)).toEqual([1, 2, 3]);
      expect(spins.map((x) => x.result)).toEqual(viewer === "drawer" ? ["sun", "wild", "dusk"] : ["miss", "miss", "dusk"]);
      expect(spinsSince(v, viewer, 9)).toEqual(spins.slice(1));
      expect(spinsSince(v, viewer, 11)).toEqual([]);
      expect(spinsSince({ ...v, roulette: table().roulette }, viewer, 8)).toEqual([]);
    }
  });

  it("keeps the first frame intact as the next draw arrives", () => {
    const s = apply(table(), "drawer", { type: "draw" });
    const first = spinsSince(viewFor(s, "host"), "host", 8);
    const next = apply(s, "drawer", { type: "draw" });
    expect([...first, ...spinsSince(viewFor(next, "host"), "host", 9)]).toEqual(spinsSince(viewFor(next, "host"), "host", 8));
    expect(spinsSince(table(), "guest", 0)).toEqual([]);
  });
});
