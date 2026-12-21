import { afterEach, expect, it, vi } from "vitest";
import { createApplause } from "./applause";

afterEach(() => vi.unstubAllGlobals());

function table() {
  const fetch = vi.fn(async (url: string) => new Response(url));
  vi.stubGlobal("fetch", fetch);
  const source = () => ({
    buffer: null as AudioBuffer | null,
    playbackRate: { value: 1 },
    connect: vi.fn((node) => node),
    start: vi.fn(),
    stop: vi.fn(),
    onended: () => {},
  });
  const voices: ReturnType<typeof source>[] = [];
  const ctx = {
    currentTime: 1,
    decodeAudioData: vi.fn(async (bytes: ArrayBuffer) => ({ url: new TextDecoder().decode(bytes) })),
    createBufferSource() {
      const src = source();
      voices.push(src);
      return src;
    },
    createGain: () => ({ gain: { setTargetAtTime: vi.fn() }, connect: vi.fn() }),
  };
  const enabled = vi.fn(() => true);
  const play = createApplause(ctx as unknown as AudioContext, {} as AudioNode, enabled);
  return { play, voices, fetch, enabled, ctx };
}

it("alternates close claps, keeps the crowd separate and decodes each only once", async () => {
  const { play, voices, fetch, ctx } = table();
  await play();
  await Promise.all([play("Fern"), play("Olive")]);
  await play("Fern");
  const [crowd, a, b, again] = voices;
  expect(new Set(voices.map((v) => v.buffer)).size).toBe(3);
  expect(a.buffer).toBe(again.buffer);
  expect(a.stop).toHaveBeenCalledOnce();
  expect(b.stop).not.toHaveBeenCalled();
  expect(b.start.mock.calls[0][0]).toBeGreaterThan(a.start.mock.calls[0][0]);
  expect(crowd.stop).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(ctx.decodeAudioData).toHaveBeenCalledTimes(3);
  a.onended();
  await play("Fern");
  expect(again.stop).toHaveBeenCalledOnce();
});

it("only starts the latest tap from one player during loading", async () => {
  const { play, voices } = table();
  await Promise.all([play("Fern"), play("Fern"), play("Fern")]);
  expect(voices.map((v) => v.start.mock.calls.length)).toEqual([0, 0, 1]);
});

it("respects mute during decoding and on later taps", async () => {
  const { play, voices, enabled } = table();
  const first = play("Fern");
  enabled.mockReturnValue(false);
  await first;
  await play("Olive");
  expect(voices).toHaveLength(1);
  expect(voices[0].start).not.toHaveBeenCalled();
  enabled.mockReturnValue(true);
  await play("Fern");
  expect(voices[1].start).toHaveBeenCalledOnce();
});

it("retries an unavailable clip without breaking the next cheer", async () => {
  const { play, voices, ctx, fetch } = table();
  ctx.decodeAudioData.mockRejectedValueOnce(new Error("Decode failed"));
  await play("Fern");
  await play("Fern");
  await play("Fern");
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(voices.map((v) => v.start.mock.calls.length)).toEqual([0, 1, 1]);
});
