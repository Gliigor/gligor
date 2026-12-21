import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useCompleteOnce, useRoundFinish } from "../kit";
import { Clock } from "../ui/Clock";

afterEach(() => { vi.useRealTimers(); });

describe("Pepetle finish timing", () => {
  it.each([150, 1050])("scores the last move before a %i ms reveal", (revealMs) => {
    vi.useFakeTimers();
    const settle = vi.fn();
    let submit: ReturnType<typeof useCompleteOnce>;
    function Game() {
      const { complete } = useRoundFinish(1, settle);
      submit = useCompleteOnce(complete);
      return null;
    }
    renderToStaticMarkup(createElement(Game));
    vi.setSystemTime(20_051);
    submit!({ success: true, adjustSeconds: -15 }, revealMs);
    submit!({ success: false }, 0);
    vi.advanceTimersByTime(revealMs - 1);
    expect(settle).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(settle).toHaveBeenCalledOnce();
    expect(settle).toHaveBeenCalledWith({ success: true, adjustSeconds: -15 }, 20_051);
  });

  it("keeps the practice clock at the solve time even if rendering is delayed", () => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    const clock = createElement(Clock, { startedAt: 1000, stoppedAt: 21_185, penaltyMs: 0 });
    expect(renderToStaticMarkup(clock)).toContain("0:20.1");
  });
});
