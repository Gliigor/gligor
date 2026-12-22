// Sound for the frog games, synthesized with Web Audio except for recorded applause.
//
// - Music: "Lily Pad Lounge", an original slow bossa in the elevator-music
//   style (electric piano, vibraphone, upright bass, brushes). It loops.
// - Effects: card taps, turn chimes, the sad trombone for a blunder, claps…
//
// Browsers only allow sound after the player has touched the page, so nothing
// plays until the first tap. Music starts at 30% and both volumes are saved.
import { useEffect, useSyncExternalStore } from "react";
import { createApplause } from "./applause";
import { useStageVisible } from "./stageContext";

export interface Volumes {
  music: number;
  sfx: number;
}

const KEY = "frog-games-sound";
const DEFAULTS: Volumes = { music: 0.3, sfx: 0.7 };

function loadVolumes(): Volumes {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    const ok = (n: unknown) => typeof n === "number" && n >= 0 && n <= 1;
    if (raw && ok(raw.music) && ok(raw.sfx)) return { music: raw.music, sfx: raw.sfx };
  } catch {
    /* ignore */
  }
  return { ...DEFAULTS };
}

let volumes = loadVolumes();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

let ctx: AudioContext | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let reverb: ConvolverNode | null = null;
let noise: AudioBuffer | null = null;
let applause: ReturnType<typeof createApplause> | undefined;

/** Slider value 0–1 → gain. Squared so the low end is gentle; 30% music is background level. */
const musicGain = (v: number) => v * v * 0.55;
const sfxGain = (v: number) => v * v * 0.9;

function impulse(c: AudioContext, seconds: number, decay: number) {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

function ensure(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    return null;
  }
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 3;
  comp.connect(ctx.destination);

  reverb = ctx.createConvolver();
  reverb.buffer = impulse(ctx, 2.2, 3);
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  reverb.connect(wet).connect(comp);

  musicBus = ctx.createGain();
  musicBus.gain.value = musicGain(volumes.music);
  musicBus.connect(comp);
  musicBus.connect(reverb);

  sfxBus = ctx.createGain();
  sfxBus.gain.value = sfxGain(volumes.sfx);
  sfxBus.connect(comp);
  applause = createApplause(ctx, sfxBus, ready);

  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

/** Call from a tap/click: creates or resumes the audio context. */
export function unlockAudio() {
  const c = ensure();
  if (!c) return;
  const go = () => musicWanted > 0 && startMusic();
  if (c.state === "suspended") void c.resume().then(go, () => undefined);
  else go();
}

export function getVolumes(): Volumes {
  return volumes;
}

export function setVolume(kind: keyof Volumes, value: number) {
  volumes = { ...volumes, [kind]: Math.min(1, Math.max(0, value)) };
  try {
    localStorage.setItem(KEY, JSON.stringify(volumes));
  } catch {
    /* ignore */
  }
  if (ctx && musicBus && sfxBus) {
    const t = ctx.currentTime;
    musicBus.gain.setTargetAtTime(musicGain(volumes.music), t, 0.05);
    sfxBus.gain.setTargetAtTime(sfxGain(volumes.sfx), t, 0.03);
  }
  emit();
}

export function useVolumes(): Volumes {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => volumes,
    () => DEFAULTS,
  );
}

// ------------------------------------------------------------------ voices

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function env(g: GainNode, t: number, peak: number, attack: number, hold: number, release: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setTargetAtTime(peak * 0.6, t + attack, hold * 0.5);
  g.gain.setTargetAtTime(0.0001, t + attack + hold, release / 3);
}

/** Electric piano: a sine with a soft bell partial. */
function epiano(out: AudioNode, midi: number, t: number, dur: number, vel = 0.12) {
  const c = ctx!;
  const f = midiHz(midi);
  const g = c.createGain();
  env(g, t, vel, 0.012, dur, 0.9);
  const car = c.createOscillator();
  car.frequency.value = f;
  const mod = c.createOscillator();
  mod.frequency.value = f * 2;
  const modGain = c.createGain();
  modGain.gain.setValueAtTime(f * 0.9, t);
  modGain.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.5);
  mod.connect(modGain).connect(car.frequency);
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 2400;
  car.connect(lp).connect(g).connect(out);
  const end = t + dur + 1.2;
  car.start(t);
  mod.start(t);
  car.stop(end);
  mod.stop(end);
}

/** Vibraphone: pure tone with a slow tremolo. */
function vibes(out: AudioNode, midi: number, t: number, dur: number, vel = 0.1) {
  const c = ctx!;
  const g = c.createGain();
  env(g, t, vel, 0.006, Math.max(0.25, dur), 1.4);
  const o = c.createOscillator();
  o.frequency.value = midiHz(midi);
  const o2 = c.createOscillator();
  o2.frequency.value = midiHz(midi) * 4;
  const g2 = c.createGain();
  g2.gain.setValueAtTime(vel * 0.25, t);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
  const trem = c.createGain();
  trem.gain.value = 1;
  const lfo = c.createOscillator();
  lfo.frequency.value = 5.2;
  const depth = c.createGain();
  depth.gain.value = 0.22;
  lfo.connect(depth).connect(trem.gain);
  o.connect(trem);
  o2.connect(g2).connect(trem);
  trem.connect(g).connect(out);
  const end = t + dur + 1.6;
  [o, o2, lfo].forEach((x) => {
    x.start(t);
    x.stop(end);
  });
}

/** Upright bass: a round plucked triangle. */
function bass(out: AudioNode, midi: number, t: number, dur: number, vel = 0.32) {
  const c = ctx!;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.015);
  g.gain.setTargetAtTime(vel * 0.45, t + 0.02, 0.12);
  g.gain.setTargetAtTime(0.0001, t + dur, 0.06);
  const o = c.createOscillator();
  o.type = "triangle";
  o.frequency.value = midiHz(midi);
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(900, t);
  lp.frequency.exponentialRampToValueAtTime(260, t + 0.25);
  o.connect(lp).connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.4);
}

/** Filtered noise: brushes and rim clicks. */
function hiss(out: AudioNode, t: number, dur: number, vel: number, freq: number, q = 0.8, type: BiquadFilterType = "bandpass") {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.9 + Math.random() * 0.2;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + Math.min(0.01, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

/** A struck tone. The returned pitch can be bent while its level decays. */
function strike(out: AudioNode, t: number, hz: number, peak: number, decay: number) {
  const c = out.context;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.frequency.setValueAtTime(hz, t);
  env(gain, t, peak, 0.003, 0.015, decay);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + 0.02 + decay * 2.5);
  return osc.frequency;
}

// ------------------------------------------------------------------ the tune

const BPM = 92;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;

// Each bar: chords as [beat, bass root, voicing].
type Chord = [number, number, number[]];
const BARS: Chord[][] = [
  // A
  [[0, 41, [53, 57, 60, 64]]], // Fmaj7
  [[0, 40, [52, 55, 59, 62]], [2, 45, [55, 61, 64, 67]]], // Em7 A7
  [[0, 38, [53, 57, 60, 64]]], // Dm9
  [[0, 43, [53, 59, 64, 69]]], // G13
  [[0, 36, [52, 55, 59, 62]]], // Cmaj9
  [[0, 45, [55, 60, 64, 67]]], // Am7
  [[0, 38, [53, 57, 60, 65]]], // Dm7
  [[0, 43, [53, 60, 62, 65]], [2, 43, [53, 59, 62, 65]]], // G7sus G7
  // B
  [[0, 45, [55, 60, 64, 67]]], // Am7
  [[0, 38, [54, 60, 64, 66]]], // D9
  [[0, 38, [53, 57, 60, 64]]], // Dm7
  [[0, 43, [53, 59, 62, 65]]], // G7
  [[0, 40, [52, 55, 59, 62]], [2, 45, [55, 61, 64, 67]]], // Em7 A7
  [[0, 38, [53, 57, 60, 64]], [2, 43, [53, 59, 62, 65]]], // Dm7 G7
  [[0, 36, [52, 55, 59, 64]]], // Cmaj7
  [[0, 43, [53, 59, 62, 65]]], // G7
];

// The vibraphone line: per bar, [beat, midi, beats].
const MELODY: [number, number, number][][] = [
  [[0, 76, 1.5], [1.5, 79, 0.5], [2, 81, 1], [3, 79, 0.5], [3.5, 76, 0.5]],
  [[0, 74, 1.5], [1.5, 76, 0.5], [2, 73, 1.5], [3.5, 76, 0.5]],
  [[0, 77, 1], [1, 76, 0.5], [1.5, 74, 0.5], [2, 72, 1.5], [3.5, 74, 0.5]],
  [[0, 76, 2.5], [3, 71, 0.5], [3.5, 74, 0.5]],
  [[0, 76, 1.5], [1.5, 79, 0.5], [2, 83, 1], [3, 81, 0.5], [3.5, 79, 0.5]],
  [[0, 76, 1.5], [1.5, 72, 0.5], [2, 69, 1.5], [3.5, 72, 0.5]],
  [[0, 74, 1], [1, 77, 0.5], [1.5, 81, 1.5], [3, 79, 0.5], [3.5, 77, 0.5]],
  [[0, 76, 1], [1, 74, 1], [2, 71, 2]],
  [[0, 84, 1.5], [1.5, 83, 0.5], [2, 81, 1], [3, 79, 1]],
  [[0, 78, 2], [2, 76, 0.5], [2.5, 78, 0.5], [3, 81, 1]],
  [[0, 77, 1.5], [1.5, 76, 0.5], [2, 74, 1], [3, 72, 1]],
  [[0, 71, 2], [2, 74, 0.5], [2.5, 77, 0.5], [3, 79, 1]],
  [[0, 79, 1], [1, 76, 1], [2, 79, 1], [3, 73, 1]],
  [[0, 77, 1], [1, 74, 1], [2, 71, 1], [3, 67, 1]],
  [[0, 76, 3], [3, 74, 0.5], [3.5, 72, 0.5]],
  [[0, 74, 2]],
];

// Bossa comping and rim clicks over two bars, in eighth notes.
const COMP = [0, 3, 6, 10, 13];
const RIM = [0, 3, 6, 10, 12];

function playBar(bar: number, t: number) {
  const out = musicBus!;
  const chords = BARS[bar % BARS.length];
  const chordAt = (beat: number) => [...chords].reverse().find((ch) => ch[0] <= beat) ?? chords[0];
  const half = bar % 2;

  // bass: root on 1, fifth on the "and" of 2, root on 3, fifth on the "and" of 4
  for (const [beat, fifth] of [[0, false], [1.5, true], [2, false], [3.5, true]] as [number, boolean][]) {
    const root = chordAt(beat)[1];
    bass(out, root + (fifth ? 7 : 0) - (fifth && root + 7 > 50 ? 12 : 0), t + beat * BEAT, beat % 1 ? BEAT * 0.45 : BEAT * 1.3);
  }
  // piano comping
  for (const e of COMP) {
    if (Math.floor(e / 8) !== half) continue;
    const beat = (e % 8) / 2;
    for (const m of chordAt(beat)[2]) epiano(out, m, t + beat * BEAT + Math.random() * 0.012, BEAT * 0.8, 0.045);
  }
  // brushes on every beat, soft rim click on the clave
  for (let b = 0; b < 4; b++) hiss(out, t + b * BEAT, BEAT * 0.9, b % 2 ? 0.05 : 0.035, 6500, 0.4, "highpass");
  for (const e of RIM) {
    if (Math.floor(e / 8) !== half) continue;
    hiss(out, t + ((e % 8) / 2) * BEAT, 0.05, 0.07, 1800, 5);
  }
  // melody (resting every other time through the A section, so it breathes)
  const pass = Math.floor(bar / BARS.length);
  if (pass % 2 === 1 && bar % BARS.length < 8) return;
  for (const [beat, m, dur] of MELODY[bar % MELODY.length]) vibes(out, m, t + beat * BEAT, dur * BEAT, 0.085);
}

let musicWanted = 0;
let schedule: ReturnType<typeof setInterval> | null = null;
let nextBar = 0;
let nextTime = 0;

function startMusic() {
  const c = ensure();
  if (!c || schedule || c.state !== "running") return;
  nextTime = c.currentTime + 0.1;
  musicBus!.gain.cancelScheduledValues(c.currentTime);
  musicBus!.gain.setValueAtTime(0.0001, c.currentTime);
  musicBus!.gain.linearRampToValueAtTime(musicGain(volumes.music), c.currentTime + 2.5); // gentle fade in
  schedule = setInterval(() => {
    if (!ctx) return;
    while (nextTime < ctx.currentTime + 0.6) {
      if (volumes.music > 0) playBar(nextBar, nextTime);
      nextBar++;
      nextTime += BAR;
    }
  }, 150);
}

function stopMusic() {
  if (schedule) clearInterval(schedule);
  schedule = null;
  if (ctx && musicBus) {
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3);
    // let the tail fade, then restore the level for next time
    const restore = () => musicBus && ctx && musicBus.gain.setTargetAtTime(musicGain(volumes.music), ctx.currentTime, 0.01);
    setTimeout(() => !schedule && restore(), 1500);
  }
}

/**
 * Plays the background tune while the calling component is mounted and on
 * screen (and the player has touched the page at least once). Pass false to
 * keep it quiet.
 */
export function useMusic(wanted = true) {
  const on = useStageVisible() && wanted; // a game left running in the background stays quiet
  useEffect(() => {
    if (!on) return;
    musicWanted++;
    const c = ctx;
    if (c && c.state === "running") startMusic();
    const kick = () => unlockAudio();
    window.addEventListener("pointerdown", kick);
    window.addEventListener("keydown", kick);
    return () => {
      window.removeEventListener("pointerdown", kick);
      window.removeEventListener("keydown", kick);
      musicWanted--;
      if (musicWanted <= 0) stopMusic();
    };
  }, [on]);
}

/** Makes sure taps anywhere unlock sound effects (without starting the music). */
export function useSoundUnlock() {
  useEffect(() => {
    const kick = () => unlockAudio();
    window.addEventListener("pointerdown", kick);
    window.addEventListener("keydown", kick);
    return () => {
      window.removeEventListener("pointerdown", kick);
      window.removeEventListener("keydown", kick);
    };
  }, []);
}

// ------------------------------------------------------------------ effects

export type Sfx =
  | "punchBell"
  | "punchWind"
  | "punchHit"
  | "punchBlock"
  | "punchOut"
  | "leap"
  | "splash"
  | "card"
  | "pick"
  | "turn"
  | "tick"
  | "tock"
  | "heartbeat"
  | "timeout"
  | "blunder"
  | "mistake"
  | "great"
  | "brilliant"
  | "clap"
  | "applause"
  | "chat"
  | "win"
  | "error"
  | "dice";

const ready = () => !!ctx && ctx.state === "running" && volumes.sfx > 0;

export function playSfx(kind: Sfx) {
  if (!ready()) return;
  const c = ctx!;
  const out = sfxBus!;
  const t = c.currentTime + 0.01;
  switch (kind) {
    case "punchBell":
      // Detuned steel resonances beat against each other after the hammer tap.
      hiss(out, t, 0.05, 0.17, 3800);
      strike(out, t, 846, 0.108, 0.69);
      strike(out, t, 851, 0.052, 0.52);
      strike(out, t, 1923, 0.072, 0.34);
      strike(out, t, 3080, 0.041, 0.17);
      break;
    case "punchWind":
      // Spring release followed by air rushing past the glove.
      strike(out, t, 175, 0.104, 0.17).exponentialRampToValueAtTime(580, t + 0.13);
      hiss(out, t, 0.19, 0.28, 550);
      hiss(out, t + 0.045, 0.16, 0.36, 1160);
      hiss(out, t + 0.09, 0.14, 0.32, 2540);
      break;
    case "punchHit":
      // A leather crack over a low thump and a higher knock for phone speakers.
      hiss(out, t, 0.085, 0.48, 3400);
      hiss(out, t + 0.009, 0.15, 0.39, 840);
      strike(out, t, 192, 0.32, 0.165).exponentialRampToValueAtTime(58, t + 0.074);
      strike(out, t, 432, 0.16, 0.076).exponentialRampToValueAtTime(164, t + 0.05);
      break;
    case "punchBlock":
      hiss(out, t, 0.08, 0.31, 1900);
      strike(out, t, 285, 0.19, 0.39)
        .exponentialRampToValueAtTime(148, t + 0.036)
        .exponentialRampToValueAtTime(532, t + 0.094)
        .exponentialRampToValueAtTime(310, t + 0.145)
        .exponentialRampToValueAtTime(462, t + 0.196)
        .exponentialRampToValueAtTime(386, t + 0.25);
      break;
    case "punchOut":
      // Falling whistle, splash, then bubbles.
      strike(out, t, 910, 0.115, 0.45).exponentialRampToValueAtTime(128, t + 0.23);
      hiss(out, t + 0.22, 0.44, 0.49, 1360);
      hiss(out, t + 0.28, 0.33, 0.29, 3260);
      strike(out, t + 0.22, 165, 0.21, 0.16).exponentialRampToValueAtTime(67, t + 0.32);
      strike(out, t + 0.31, 300, 0.13, 0.12).exponentialRampToValueAtTime(910, t + 0.39);
      strike(out, t + 0.4, 435, 0.11, 0.09).exponentialRampToValueAtTime(1220, t + 0.46);
      break;
    case "leap":
    case "splash": {
      // Upward pitch bend on takeoff, then a short wash and three water drops.
      const landing = kind === "splash";
      if (landing) hiss(out, t, 0.19, 0.48, 1700, 0.75);
      for (let i = 0; i < (landing ? 3 : 1); i++) {
        const start = t + i * 0.044;
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.frequency.setValueAtTime(landing ? 690 - 110 * i : 236, start);
        osc.frequency.exponentialRampToValueAtTime(landing ? 235 + i * 56 : 840, start + 0.16);
        env(gain, start, 0.14, 0.008, 0.02, 0.15);
        osc.connect(gain).connect(out);
        osc.start(start);
        osc.stop(start + 0.21);
      }
      break;
    }
    case "card":
      hiss(out, t, 0.07, 0.35, 2400, 1.2);
      epiano(out, 67, t, 0.05, 0.05);
      break;
    case "pick":
      hiss(out, t, 0.04, 0.18, 3600, 2);
      break;
    case "dice":
      // a handful of dice clattering in a cup, then landing
      for (let i = 0; i < 9; i++) hiss(out, t + i * 0.045 + Math.random() * 0.02, 0.025, 0.22, 2600 + Math.random() * 1800, 3);
      hiss(out, t + 0.47, 0.06, 0.3, 1400, 1.5);
      break;
    case "turn":
      vibes(out, 76, t, 0.25, 0.16);
      vibes(out, 81, t + 0.14, 0.5, 0.16);
      break;
    case "tick":
      hiss(out, t, 0.03, 0.2, 3000, 8);
      break;
    case "tock":
      hiss(out, t, 0.05, 0.3, 1500, 8);
      epiano(out, 84, t, 0.05, 0.05);
      break;
    case "heartbeat":
      bass(out, 38, t, 0.055, 0.23);
      bass(out, 34, t + 0.165, 0.07, 0.16);
      break;
    case "timeout": {
      const o = c.createOscillator();
      o.type = "square";
      o.frequency.value = 110;
      const g = c.createGain();
      env(g, t, 0.08, 0.01, 0.35, 0.2);
      const lp = c.createBiquadFilter();
      lp.frequency.value = 700;
      o.connect(lp).connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.8);
      break;
    }
    case "blunder":
    case "mistake": {
      // the sad trombone: three falling notes and a wobbly last one
      const notes = kind === "blunder" ? [58, 57, 56, 55] : [62, 60];
      notes.forEach((m, i) => {
        const at = t + i * 0.32;
        const last = i === notes.length - 1;
        const len = last ? 0.9 : 0.28;
        const o = c.createOscillator();
        o.type = "sawtooth";
        o.frequency.setValueAtTime(midiHz(m), at);
        if (last) {
          const lfo = c.createOscillator();
          lfo.frequency.value = 6;
          const d = c.createGain();
          d.gain.value = 6;
          lfo.connect(d).connect(o.frequency);
          lfo.start(at);
          lfo.stop(at + len + 0.1);
          o.frequency.linearRampToValueAtTime(midiHz(m - 1), at + len);
        }
        const lp = c.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(500, at);
        lp.frequency.linearRampToValueAtTime(1300, at + 0.08);
        lp.frequency.linearRampToValueAtTime(600, at + len);
        const g = c.createGain();
        env(g, at, 0.12, 0.03, len * 0.8, 0.12);
        o.connect(lp).connect(g).connect(out);
        o.start(at);
        o.stop(at + len + 0.2);
      });
      break;
    }
    case "great":
      [72, 76, 79].forEach((m, i) => vibes(out, m, t + i * 0.07, 0.3, 0.12));
      break;
    case "brilliant":
      [72, 76, 79, 84, 88, 91].forEach((m, i) => vibes(out, m, t + i * 0.06, 0.5, 0.11));
      break;
    case "clap":
      playApplause("table");
      break;
    case "applause":
      void applause?.();
      break;
    case "chat":
      vibes(out, 88, t, 0.12, 0.07);
      break;
    case "win":
      [67, 72, 76, 79, 84].forEach((m, i) => vibes(out, m, t + i * 0.12, i === 4 ? 1 : 0.3, 0.14));
      [48, 55, 60].forEach((m) => epiano(out, m, t + 0.48, 1.2, 0.07));
      break;
    case "error":
      hiss(out, t, 0.08, 0.18, 300, 2);
      break;
  }
}

/** A player clapping for someone at the table, including Pepe 7 ovations. */
export function playApplause(who: string) {
  void applause?.(who);
}
