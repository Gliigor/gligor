import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PepoCard } from "./Card";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addPlayer, apply, cannonShot, cardName, newGame, viewFor, type Card, type GameState } from "./engine";

function table(first: Card["kind"] = "splash"): GameState {
  const game = ["alice", "bob", "cleo", "dino"].reduce(
    (s, id) => addPlayer(s, { id, name: id, bot: false }), newGame(),
  );
  const lily = (id: number): Card => ({ id, color: "lily", kind: 3 });
  return {
    ...game, phase: "playing", turn: "alice", discard: [lily(1)],
    draw: Array.from({ length: 30 }, (_, i) => lily(i + 20)), deckLeft: 30,
    players: game.players.map((p, i) => ({
      ...p, count: 2, hand: [i ? lily(i + 3) : { id: 2, color: first === "wild4" ? null : "lily", kind: first }, lily(i + 10)],
    })),
  };
}

describe("Extreme cannon", () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it("keeps the original shot probabilities", () => {
    expect(Array.from({ length: 100 }, (_, i) => cannonShot(() => (i + .5) / 100)).reduce((totals, n) => {
      totals[n]++;
      return totals;
    }, Array(7).fill(0))).toEqual([42, 22, 14, 10, 7, 3, 2]);
  });

  it("shares one result per opponent for Splash, including misses and no card identities", () => {
    vi.spyOn(Math, "random").mockReturnValueOnce(.1).mockReturnValueOnce(.5).mockReturnValueOnce(.999).mockReturnValue(.8);
    const next = apply(table(), "alice", { type: "play", id: 2 });
    const guest = viewFor(next, "bob");
    expect(guest.shot).toEqual({ by: "dino", n: 6, seq: 3, targets: [
      { by: "bob", n: 0 }, { by: "cleo", n: 1 }, { by: "dino", n: 6 },
    ] });
    expect(guest.players.map((p) => p.count)).toEqual([1, 2, 3, 8]);
    expect(guest.players[3].hand).toEqual([]);
    expect(apply(next, "bob", { type: "draw" }).shot?.targets).toEqual([{ by: "bob", n: 3 }]);
  });

  it.each([[.1, 0], [.999, 6]])("rolls once for a coloured +? at %s, even on a miss", (roll, n) => {
    const random = vi.spyOn(Math, "random").mockReturnValue(roll);
    const next = apply(table("plus2"), "alice", { type: "play", id: 2 });
    expect(random).toHaveBeenCalledTimes(1);
    expect(next.shot?.targets).toEqual([{ by: "bob", n }]);
    expect(next.players[1].count).toBe(2 + n);
    expect(next.turn).toBe("cleo");
    expect(next.log[0].text).toBe("alice plays Lily +? (1 cannon shot).");
  });

  it("rolls both wild +? shots independently and awards their sum", () => {
    const random = vi.spyOn(Math, "random").mockReturnValueOnce(.7).mockReturnValueOnce(.9);
    const next = apply(table("wild4"), "alice", { type: "play", id: 2, color: "lily" });
    expect(next.shot).toEqual({ by: "bob", n: 6, seq: 1, targets: [{ by: "bob", n: 2 }, { by: "bob", n: 4 }] });
    expect(random).toHaveBeenCalledTimes(2);
    expect(next.players[1].count).toBe(8);
    expect(next.log[0].text).toBe("alice plays Pepe +? (2 cannon shots) and picks Lily.");
  });

  it("names the cannon card in a mismatch error", () => {
    const game = table();
    game.color = "sun";
    game.discard = [{ id: 1, color: "sun", kind: "plus2" }];
    expect(() => apply(game, "alice", { type: "play", id: 2 })).toThrow("+? (1 cannon shot)");
  });

  it.each(["plus2", "wild4"] as const)("shows %s as a random effect on hand and discard only in Extreme", (kind) => {
    const card = table(kind).players[0].hand[0];
    const shots = kind === "plus2" ? 1 : 2;
    const name = shots === 1 ? "Lily +? (1 cannon shot)" : "Pepe +? (2 cannon shots)";
    const hand = { card, onClick: () => {}, size: "sm" as const };
    const discard = { card, as: "lily" as const, size: "lg" as const };
    for (const props of [hand, discard]) {
      const html = renderToStaticMarkup(createElement(PepoCard, { ...props, mode: "extreme" }));
      expect(html).toContain(`aria-label="${props === hand ? "Play" : "Discard"} ${name}, 0 to 6 random cards per shot"`);
      expect(html.match(/>\+\?</g)).toHaveLength(2);
      expect(html).toContain(`×${shots}`);
      expect(html).not.toMatch(/\+[24]/);
    }
    const classic = renderToStaticMarkup(createElement(PepoCard, { ...hand, mode: "classic" }));
    expect(classic).toContain(shots === 1 ? "+2" : "+4");
    expect(classic).not.toContain("+?");
    expect(cardName(card, "classic")).toBe(shots === 1 ? "Lily +2" : "Pepe +4");
  });

  it("preserves fixed +2 draws in Classic and stacks in No Mercy", () => {
    const game = table("plus2");
    const classic = apply({ ...game, mode: "classic" }, "alice", { type: "play", id: 2 });
    expect(classic.players[1].count).toBe(4);
    expect(classic.shot).toBeNull();
    const mercy = apply({ ...game, mode: "nomercy" }, "alice", { type: "play", id: 2 });
    expect(mercy.stack).toEqual({ total: 2, min: 2 });
    expect(mercy.log[0].text).toContain("Lily +2");
    expect(mercy.shot).toBeNull();
  });
});
