import { test } from "node:test";
import assert from "node:assert/strict";
import { calculate } from "../src/scripts/calculator.ts";

test("netto = besparing − €100 − €20 per persoon", () => {
  const r = calculate(50, 2, 1, 100, 20);
  assert.equal(Math.round(r.monthly), 433);
  assert.equal(r.subs, 20);
  assert.equal(Math.round(r.net), 313);
  assert.equal(r.breakeven, 120 / 50);
});

test("meer mensen: alleen het abonnement telt per persoon op", () => {
  const r = calculate(50, 2, 3, 100, 20);
  assert.equal(r.subs, 60);
  assert.equal(Math.round(r.net), Math.round(2 * 4.33 * 50 * 3 - 160));
});

test("geen uurtarief geeft geen deling door nul", () => {
  assert.equal(calculate(0, 2, 1, 100, 20).breakeven, 0);
});
