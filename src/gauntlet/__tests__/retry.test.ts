import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import type { GameModule } from "../contract";
import { Results } from "../pages/Results";
import { roundSeed } from "../plan";
import type { RunResult } from "../race";

afterEach(() => { vi.unstubAllGlobals(); });

it("offers the original round in practice only for missed and skipped splits", () => {
  vi.stubGlobal("window", { location: { origin: "https://example.com", pathname: "/" } });
  const plan = ["angle", "wordle", "minesweeper"];
  const me: RunResult = {
    code: "AAAB", name: "Fern", finishedAt: 1000, plan,
    splits: [
      { id: "angle", outcome: "solved", ms: 12000 },
      { id: "wordle", outcome: "failed", ms: 23000 },
      { id: "minesweeper", outcome: "skipped", ms: 45000 },
    ],
  };
  const modules: Record<string, GameModule> = {};
  for (const id of plan) {
    modules[id] = { meta: { title: id, id, icon: "", howTo: "", targetSeconds: 40 }, Component: () => null };
  }
  const result = createElement(Results, { me, modules, rivals: [], onReplay: vi.fn() });
  const html = renderToStaticMarkup(createElement(StaticRouter, { location: "/pepetle" }, result));
  expect(html).not.toContain("/play/angle");
  for (const i of [1, 2]) {
    expect(html).toContain(`/pepetle/play/${plan[i]}?seed=${encodeURIComponent(roundSeed(me.code, i, plan[i]))}`);
  }
});
