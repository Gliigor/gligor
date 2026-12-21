import first from "./sounds/clap-a.mp3";
import second from "./sounds/clap-b.mp3";
import audience from "./sounds/applause.mp3";

/** One player per AudioContext, warmed on the first gesture in a game that uses sound. */
export function createApplause(ctx: AudioContext, output: AudioNode, enabled: () => boolean) {
  const clips = new Map<string, Promise<AudioBuffer | null>>();
  function load(url: string) {
    const cached = clips.get(url);
    if (cached) return cached;
    const clip = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error("Unavailable clap recording");
        return res.arrayBuffer();
      })
      .then((bytes) => ctx.decodeAudioData(bytes))
      .catch(() => {
        // A failed preload should never block a game or poison the cache.
        clips.delete(url);
        return null;
      });
    clips.set(url, clip);
    return clip;
  }
  const takes = [first, second];
  [...takes, audience].forEach(load);
  let next = 0;

  // No player ID means the automatic end-of-match crowd. It can play under a cheer.
  const voices = new Map<string | undefined, { src: AudioBufferSourceNode; gain: GainNode }>();
  return async (who?: string) => {
    if (!enabled()) return;
    const old = voices.get(who);
    if (old?.src.buffer) {
      old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.004);
      old.src.stop(ctx.currentTime + 0.02);
    }

    const crowd = who === undefined;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    const voice = { src, gain };
    const started = performance.now();
    voices.set(who, voice);
    const others = voices.size - 1;
    const buffer = await load(crowd ? audience : takes[next++ % takes.length]);
    // Don't replay superseded taps, muted sounds or a burst of late network responses.
    if (voices.get(who) !== voice) return;
    if (!buffer || !enabled() || performance.now() - started > 500) {
      voices.delete(who);
      return;
    }

    src.buffer = buffer;
    if (!crowd) src.playbackRate.value = 0.97 + Math.random() * 0.06;
    gain.gain.value = crowd ? 0.64 : 1 / Math.sqrt(1 + others * 0.5);
    src.connect(gain).connect(output);
    src.onended = () => {
      if (voices.get(who) === voice) voices.delete(who);
    };
    // Spread simultaneous impacts slightly when the relay batches several players.
    src.start(ctx.currentTime + (crowd ? 0 : Math.min(others, 5) * 0.009));
  };
}
