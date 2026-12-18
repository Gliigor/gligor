/** Tiny synthesised sounds for the race (engine, wind, bumps, beeps, jingle) and the music. */
import { RaceMusic, currentSongName } from "./music";

const LS_MUTE = "pepe-rally/muted";
const LS_MUSIC = "pepe-rally/music-off";
/** Sound effects stay quiet under the music. */
const SFX_VOL = 0.22;
const LS_MUSIC_VOL = "pepe-rally/music-volume";
/** Music gain at 100% on the slider; the slider starts at 50%. */
const MUSIC_MAX = 0.64;

export class RallyAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engA: OscillatorNode | null = null;
  private engB: OscillatorNode | null = null;
  private engGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private music: RaceMusic | null = null;
  muted: boolean;
  musicOff: boolean;
  /** Music volume from the slider, 0..1. */
  musicVolume: number;

  constructor() {
    let m = false;
    let off = false;
    let vol = 0.5;
    try {
      m = localStorage.getItem(LS_MUTE) === "1";
      off = localStorage.getItem(LS_MUSIC) === "1";
      const v = parseFloat(localStorage.getItem(LS_MUSIC_VOL) ?? "");
      if (v >= 0 && v <= 1) vol = v;
    } catch {
      /* ignore */
    }
    this.muted = m;
    this.musicOff = off;
    this.musicVolume = vol;
  }

  private get musicLevel() {
    return this.musicOff ? 0 : this.musicVolume * MUSIC_MAX;
  }

  /** Must be called from a key press or click (browsers block sound until then). */
  start() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : SFX_VOL;
    this.master.connect(ctx.destination);
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.musicLevel;
    this.musicGain.connect(ctx.destination);
    this.music = new RaceMusic(ctx, this.musicGain);
    if (!this.musicOff) this.music.play();

    // A soft, low hum rather than a buzz: triangle + sine through a gentle low-pass.
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 420;
    this.filter.Q.value = 0.7;
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0;
    this.filter.connect(this.engGain).connect(this.master);
    this.engA = ctx.createOscillator();
    this.engA.type = "triangle";
    this.engB = ctx.createOscillator();
    this.engB.type = "sine";
    const bGain = ctx.createGain();
    bGain.gain.value = 0.5;
    this.engA.connect(this.filter);
    this.engB.connect(bGain).connect(this.filter);
    this.engA.start();
    this.engB.start();

    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 900;
    bp.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    src.connect(bp).connect(this.windGain).connect(this.master);
    src.start();
  }

  setMuted(m: boolean) {
    this.muted = m;
    try {
      localStorage.setItem(LS_MUTE, m ? "1" : "0");
    } catch {
      /* ignore */
    }
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : SFX_VOL, this.ctx.currentTime, 0.05);
  }

  setMusicOff(off: boolean) {
    this.musicOff = off;
    try {
      localStorage.setItem(LS_MUSIC, off ? "1" : "0");
    } catch {
      /* ignore */
    }
    if (!this.music || !this.musicGain || !this.ctx) return;
    this.musicGain.gain.setTargetAtTime(this.musicLevel, this.ctx.currentTime, 0.05);
    if (off) this.music.stop();
    else if (!this.music.isPlaying) this.music.play();
  }

  setMusicVolume(v: number) {
    this.musicVolume = Math.min(1, Math.max(0, v));
    try {
      localStorage.setItem(LS_MUSIC_VOL, String(this.musicVolume));
    } catch {
      /* ignore */
    }
    if (this.musicGain && this.ctx) this.musicGain.gain.setTargetAtTime(this.musicLevel, this.ctx.currentTime, 0.05);
  }

  /** Skip to the next track (turning the music on if it was off); returns the track's name. */
  nextSong(): string | null {
    if (!this.music) return null;
    if (this.musicOff) this.setMusicOff(false);
    return this.music.next();
  }

  get songName() {
    return this.music?.name ?? currentSongName();
  }

  /** Call every frame. speed in m/s, throttle 0..1. */
  engine(speed: number, throttle: number, air: boolean) {
    if (!this.ctx || !this.engA || !this.engB || !this.engGain || !this.filter || !this.windGain) return;
    const t = this.ctx.currentTime;
    // Fake gears: the pitch climbs, drops a little, climbs again.
    const gear = Math.min(4, Math.floor(speed / 15));
    const inGear = (speed - gear * 15) / 15;
    const f = 55 + gear * 14 + inGear * 75 + throttle * 12 + (air ? 25 : 0);
    this.engA.frequency.setTargetAtTime(f, t, 0.05);
    this.engB.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.filter.frequency.setTargetAtTime(320 + throttle * 380 + speed * 6, t, 0.12);
    this.engGain.gain.setTargetAtTime(0.05 + throttle * 0.05, t, 0.12);
    this.windGain.gain.setTargetAtTime(Math.min(0.05, speed * speed * 0.000015), t, 0.3);
  }

  silence() {
    if (!this.ctx || !this.engGain || !this.windGain) return;
    const t = this.ctx.currentTime;
    this.engGain.gain.setTargetAtTime(0, t, 0.1);
    this.windGain.gain.setTargetAtTime(0, t, 0.1);
  }

  private blip(freq: number, dur: number, type: OscillatorType = "sine", vol = 0.25, when = 0) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  beep(go: boolean) {
    this.blip(go ? 880 : 440, go ? 0.45 : 0.2, "sine", 0.18);
  }

  checkpoint(faster: boolean | null) {
    this.blip(faster === false ? 520 : 780, 0.12, "sine", 0.16);
    this.blip(faster === false ? 440 : 1040, 0.16, "sine", 0.16, 0.09);
  }

  bump(strength: number) {
    if (!this.ctx || !this.master || strength < 2) return;
    this.blip(70 + Math.random() * 20, 0.16, "sine", Math.min(0.3, strength * 0.025));
  }

  finish(best: boolean) {
    const notes = best ? [523, 659, 784, 1047, 1319] : [523, 659, 784];
    notes.forEach((n, i) => this.blip(n, 0.3, "triangle", 0.22, i * 0.11));
  }

  dispose() {
    this.music?.dispose();
    this.music = null;
    void this.ctx?.close();
    this.ctx = null;
  }
}
