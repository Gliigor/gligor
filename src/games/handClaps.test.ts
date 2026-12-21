import { expect, it } from "vitest";
import { renderHandClaps } from "./handClaps";

it.each([44100, 48000])("renders a short stereo cheer with immediate impact and headroom at %i Hz", (rate) => {
  const channels = renderHandClaps(rate);
  const [left, right] = channels;
  expect(left).toHaveLength(right.length);
  expect(left.length / rate).toBeLessThan(1.5);
  expect(left.some((sample, i) => sample !== right[i])).toBe(true);
  for (const channel of channels) {
    expect(channel[0]).toBeGreaterThan(0);
    expect(channel.slice(rate / 2).some((sample) => sample !== 0)).toBe(true);
    expect(channel.slice(-rate / 100).every((sample) => sample === 0)).toBe(true);
    expect(channel.every((sample) => Math.abs(sample) <= 0.91)).toBe(true);
  }
});
