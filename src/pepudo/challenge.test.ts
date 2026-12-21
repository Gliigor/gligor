import { describe, expect, it } from "vitest";
import { GameState, Prediction, addPlayer, apply, newGame, totalDice, viewFor } from "./engine";
import { revealCups } from "./reveal";

function table(qty = 6, face = 5, dice = [[5, 5, 5, 4, 6], [1, 5, 5, 3, 2]]): GameState {
  let s = newGame();
  for (const id of ["a", "b", "c", "d"]) s = addPlayer(s, { id, name: id, bot: false });
  return {
    ...s, phase: "bidding", turn: "b", round: 1, bid: { by: "a", qty, face }, logSeq: 4,
    players: s.players.map((p, i) => ({ ...p, count: dice[i]?.length ?? 0, dice: dice[i] ?? [], streak: 0 })),
  };
}

const predict = (s: GameState, prediction: Prediction, id = "c") =>
  apply(s, id, { type: "predict", prediction, bidId: s.logSeq });

describe("Pepudo cup reveal", () => {
  it("distinguishes the roll from the remaining dice and adds wilds last on each screen", () => {
    const s = apply(table(), "b", { type: "dudo" });
    expect(totalDice(s)).toBe(9);
    for (const p of s.players) {
      const { cups, rolled, wilds } = revealCups(viewFor(s, p.id));
      expect(rolled).toBe(10);
      expect(cups.map((cup) => cup.hits)).toEqual([3, 2]);
      expect(wilds).toBe(1);
      expect(s.reveal?.actual).toBe(6);
    }
  });

  it("counts a Pepe bid exactly once and retains the last eliminated cup", () => {
    const s = apply(table(1, 1, [[2], [1]]), "b", { type: "dudo" });
    expect(s.phase).toBe("over");
    expect(s.winner).toBe("a");
    const { rolled, wilds, cups } = revealCups(s);
    expect(rolled).toBe(2);
    expect(wilds).toBe(0);
    expect(cups.map((c) => c.hits)).toEqual([0, 1]);
  });

  it("distinguishes a capped Calza from a successful recovery to five", () => {
    const capped = apply(table(), "b", { type: "calza" });
    expect(revealCups(capped).atCap).toBe(true);
    expect(capped.log[0].text).toContain("maximum of 5");
    expect(totalDice(capped)).toBe(10);
    const gain = apply(table(2, 4, [[4], [1, 2, 3, 5]]), "b", { type: "calza" });
    expect(revealCups(gain)).toMatchObject({ rolled: 5, atCap: false });
    expect(totalDice(gain)).toBe(6);
    expect(gain.log[0].text).toContain("wins a die");
  });
});

describe("Pepudo predictions", () => {
  it("allows private edits from eliminated players without changing the bid, turn, dice or log", () => {
    const s = table();
    const withPick = predict(predict(s, "low"), "high");
    expect(viewFor(withPick, "c").players[2].prediction).toBe("high");
    expect(viewFor(withPick, "c").players[0].dice).toEqual([]);
    for (const id of ["a", "b", "d"]) {
      expect(viewFor(withPick, id)).toEqual(viewFor(s, id));
    }
    expect(() => predict(s, "low", "a")).toThrow(/eliminated/);
    expect(() => predict(s, "exact", "unknown")).toThrow(/eliminated/);
    expect(() => predict(s, "oops" as Prediction)).toThrow(/Choose/);
  });

  it("clears old picks on a raise and rejects late guesses", () => {
    const s = predict(table(), "high");
    const raised = apply(s, "b", { type: "bid", qty: 7, face: 5 });
    expect(raised.players[2].prediction).toBeUndefined();
    expect(() => apply(raised, "c", { type: "predict", prediction: "high", bidId: s.logSeq })).toThrow(/closed/);
    const next = apply(apply(raised, "a", { type: "dudo" }), "b", { type: "next" });
    expect(() => predict(next, "high")).toThrow(/closed/);
  });

  it.each([[5, "low"], [6, "exact"], [7, "high"]] as const)("locks picks on a call of %i and awards only the right streak", (qty, answer) => {
    const s = table(qty);
    s.players[2].streak = 2;
    s.players[3].streak = 4;
    const picks = predict(predict(s, answer), answer === "high" ? "low" : "high", "d");
    const result = apply(picks, "b", { type: "dudo" });
    const control = apply(s, "b", { type: "dudo" });
    expect(result.reveal).toEqual(control.reveal);
    expect(result.players.slice(0, 2)).toEqual(control.players.slice(0, 2));
    expect(control.players[2].streak).toBe(2);
    expect(viewFor(result, "a").players[2]).toMatchObject({ prediction: answer, streak: 3 });
    expect(result.players[3].streak).toBe(0);
    expect(() => predict(result, "exact")).toThrow(/closed/);
    const next = apply(result, "a", { type: "next" });
    expect(next.players[2].prediction).toBeUndefined();
    expect(next.players[2].streak).toBe(3);
  });

  it("keeps the same winner and resets streaks for a rematch", () => {
    const s = apply(predict(table(1, 1, [[2], [1]]), "exact"), "b", { type: "dudo" });
    expect(s.winner).toBe("a");
    expect(s.players[2].streak).toBe(1);
    const next = apply(s, "a", { type: "rematch" });
    expect(next.players[2]).toMatchObject({ count: 5, streak: 0 });
    expect(next.players[2].prediction).toBeUndefined();
  });
});
