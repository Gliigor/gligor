import { describe, expect, it } from "vitest";
import { TARGET_SECONDS_MAX, TARGET_SECONDS_MIN } from "../contract";
import { registry } from "../registry";

// Runs for every registered game, so new games are checked without touching this file.
describe.each(Object.keys(registry))("game %s follows the contract", (key) => {
  it("exports a valid GameModule", async () => {
    const mod = (await registry[key]()).default;
    expect(mod, "index.ts must default-export { meta, Component }").toBeTruthy();
    expect(mod.meta.id).toBe(key);
    expect(key).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(mod.meta.title.trim().length).toBeGreaterThan(0);
    expect(mod.meta.howTo.trim().length).toBeGreaterThan(0);
    expect(mod.meta.icon.trim().length).toBeGreaterThan(0);
    expect(mod.meta.targetSeconds).toBeGreaterThanOrEqual(TARGET_SECONDS_MIN);
    expect(mod.meta.targetSeconds).toBeLessThanOrEqual(TARGET_SECONDS_MAX);
    expect(["function", "object"]).toContain(typeof mod.Component);
  });

  it("is registered from its own folder", () => {
    expect(registry[key].toString()).toContain(`/games/${key}`);
  });
});
