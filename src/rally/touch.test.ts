import { expect, it } from "vitest";
import { KEY_LEFT, KEY_RIGHT, KEY_UP } from "./sim/car";
import { TouchKeys } from "./touch";

it("releases only the affected finger on cancellation or lost capture", () => {
  const pad = new TouchKeys();
  pad.press(11, KEY_UP);
  pad.press(12, KEY_UP);
  pad.press(13, KEY_LEFT);
  pad.release(12);
  pad.release(12);
  expect(pad.bits).toBe(KEY_LEFT | KEY_UP);
  pad.release(11);
  expect(pad.bits).toBe(KEY_LEFT);
  pad.release(13);
  expect(pad.bits).toBe(0);
});

it("does not restore held steering or gas on the first input after a reset", () => {
  const pad = new TouchKeys();
  pad.press(4, KEY_LEFT);
  pad.press(3, KEY_UP);
  pad.clear();
  expect(pad.bits).toBe(0);
  pad.press(6, KEY_RIGHT);
  pad.release(4);
  expect(pad.bits).toBe(KEY_RIGHT);
});
