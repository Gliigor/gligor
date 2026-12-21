import { describe, expect, it } from "vitest";
import { formatTurnTime, syncCountdown } from "./clock";
import { GameState, newGame, viewFor } from "./engine";

const table: GameState = { ...newGame(), phase: "playing", timer: 45, turn: "a", turnAt: 100_000 };

describe("Pepebo turn clock", () => {
  it("rejoins with ten seconds left after 35 seconds, even on devices with different clocks", () => {
    const view = viewFor(table, "b", 135_000);
    expect(view.turnRemainingMs).toBe(10_000);
    for (const now of [1_000, 999_000]) {
      expect(syncCountdown(view, null, now)?.deadline).toBe(now + 10_000);
    }
  });

  it("never extends the same turn on a late update and corrects a delayed first view", () => {
    const first = syncCountdown(viewFor(table, "b", 135_000), null, 10_000);
    const late = syncCountdown(viewFor(table, "b", 136_000), first, 13_000);
    expect(late?.deadline).toBe(20_000);
    const caughtUp = syncCountdown(viewFor(table, "b", 140_000), late, 14_000);
    expect(caughtUp?.deadline).toBe(19_000);
    const next = viewFor({ ...table, turn: "b", turnAt: 145_000 }, "b", 145_000);
    expect(syncCountdown(next, caughtUp, 19_000)?.deadline).toBe(64_000);
  });

  it("keeps expired turns at zero and skips clocks when untimed or finished", () => {
    const expired = viewFor(table, "b", 150_000);
    expect(expired.turnRemainingMs).toBe(0);
    expect(syncCountdown(expired, null, 2_000)?.deadline).toBe(2_000);
    expect(syncCountdown({ ...table, timer: 0 }, null, 2_000)).toBeNull();
    expect(syncCountdown({ ...table, phase: "over" }, null, 2_000)).toBeNull();
  });

  it("can still read an older host's start time", () => {
    expect(syncCountdown(table, null, 120_000)?.deadline).toBe(145_000);
  });

  it("formats minutes and seconds without rounding down a live second", () => {
    expect([90, 60.2, 60, 59, 9.1, 0.1, -2].map(formatTurnTime)).toEqual([
      "1:30", "1:01", "1:00", "0:59", "0:10", "0:01", "0:00",
    ]);
  });
});
