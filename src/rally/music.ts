/**
 * Race music, made live with Web Audio (no audio files, nothing uploaded):
 * a few original loops in different racing styles. N (or the skip button)
 * jumps to the next one.
 *
 *   Pepe Rush    150 BPM  bright synth-pop chase (the original track)
 *   Night Gas    156 BPM  eurobeat style: octave bass, supersaw lead
 *   Drift Mode   140 BPM  drift-phonk style: 808 slides and a cowbell riff
 *   Snow Sprint  172 BPM  drum & bass style: breakbeat and a rolling bass
 */

type Chord = { root: number; minor: boolean };
type Drums = (s: number, bar: number) => { kick?: boolean; snare?: number; hat?: number; open?: boolean };

interface Song {
  name: string;
  bpm: number;
  /** One chord per bar (root as a MIDI note). */
  prog: Chord[];
  /** Bass per sixteenth: semitones above the chord root an octave down, -1 = rest. */
  bass: number[];
  bassSound: "saw" | "808" | "reese";
  drums: Drums;
  /** Chord-tone arpeggio per eighth (scale steps off the root), or none. */
  arp: number[] | null;
  /** Lead melody per bar (semitones above leadBase, -1 = rest), played from bar hookFrom. */
  hook: number[][];
  hookFrom: number;
  leadBase: number;
  lead: "soft" | "supersaw" | "cowbell" | "pluck";
  pad: boolean;
}

const C = (root: number, minor = false): Chord => ({ root, minor });

const SONGS: Song[] = [
  {
    name: "Pepe Rush",
    bpm: 150,
    prog: [C(45, true), C(41), C(48), C(43), C(45, true), C(41), C(48), C(43)],
    bass: [0, 0, 12, 0, 0, 12, 0, 12, 0, 0, 12, 0, 0, 12, 7, 12],
    bassSound: "saw",
    drums: (s) => ({ kick: s % 4 === 0, snare: s === 4 || s === 12 ? 0.22 : 0, hat: s % 4 === 2 ? 0.11 : s % 2 ? 0.035 : 0 }),
    arp: [0, 1, 2, 3, 2, 1, 0, 2],
    hook: [
      [12, -1, 10, -1, 12, -1, 15, -1, 14, -1, 12, -1, 10, -1, 7, -1],
      [8, -1, 10, -1, 12, -1, 8, -1, 7, -1, 5, -1, 7, -1, -1, -1],
      [7, -1, 10, -1, 12, -1, 15, -1, 17, -1, 15, -1, 12, -1, 10, -1],
      [14, -1, 12, -1, 10, -1, 11, -1, 14, -1, -1, -1, 19, -1, -1, -1],
    ],
    hookFrom: 4,
    leadBase: 57,
    lead: "soft",
    pad: true,
  },
  {
    // Eurobeat feel: root/octave bass on every eighth, offbeat open hats, a fast supersaw hook.
    name: "Night Gas",
    bpm: 156,
    prog: [C(42, true), C(38), C(40), C(42, true), C(42, true), C(38), C(40), C(37)],
    bass: [0, -1, 12, -1, 0, -1, 12, -1, 0, -1, 12, -1, 0, -1, 12, -1],
    bassSound: "saw",
    drums: (s) => ({ kick: s % 4 === 0, snare: s === 4 || s === 12 ? 0.26 : 0, hat: s % 4 === 2 ? 0.12 : 0.03, open: s % 4 === 2 }),
    arp: null,
    hook: [
      [12, 12, 15, -1, 12, -1, 10, 12, -1, 15, -1, 17, 19, -1, 17, 15],
      [14, 14, 17, -1, 14, -1, 12, 14, -1, 17, -1, 19, 21, -1, 19, 17],
      [16, 16, 19, -1, 16, -1, 14, 16, -1, 19, -1, 21, 23, -1, 21, 19],
      [19, -1, 17, -1, 16, -1, 14, -1, 12, -1, 14, -1, 16, -1, -1, -1],
      [12, 12, 15, -1, 12, -1, 10, 12, -1, 15, -1, 17, 19, -1, 17, 15],
      [14, 14, 17, -1, 14, -1, 12, 14, -1, 17, -1, 19, 21, -1, 19, 17],
      [16, -1, 19, -1, 21, -1, 23, -1, 24, -1, 23, -1, 21, -1, 19, -1],
      [24, -1, -1, -1, 23, -1, 21, -1, 19, -1, -1, -1, 24, -1, -1, -1],
    ],
    hookFrom: 0,
    leadBase: 54,
    lead: "supersaw",
    pad: true,
  },
  {
    // Drift-phonk feel: half-time clap, bouncy kick, sliding 808 and a cowbell riff.
    name: "Drift Mode",
    bpm: 140,
    prog: [C(38, true), C(38, true), C(34), C(36), C(38, true), C(38, true), C(34), C(33)],
    bass: [0, -1, -1, 0, -1, -1, 0, -1, -1, -1, 0, -1, 3, -1, -1, -1],
    bassSound: "808",
    drums: (s) => ({
      kick: s === 0 || s === 3 || s === 6 || s === 10,
      snare: s === 8 ? 0.3 : 0,
      hat: s % 2 === 0 ? 0.08 : s === 15 || s === 13 ? 0.05 : 0,
    }),
    arp: null,
    hook: [
      [12, -1, 12, 15, -1, 12, -1, 10, 12, -1, 15, -1, 17, -1, 15, -1],
      [12, -1, 12, 15, -1, 12, -1, 10, 8, -1, 10, -1, 7, -1, -1, -1],
    ],
    hookFrom: 0,
    leadBase: 62,
    lead: "cowbell",
    pad: true,
  },
  {
    // Drum & bass feel: two-step breakbeat and a rolling detuned bass.
    name: "Snow Sprint",
    bpm: 172,
    prog: [C(40, true), C(40, true), C(36), C(38), C(40, true), C(40, true), C(43), C(38)],
    bass: [0, -1, -1, 0, -1, -1, 0, -1, -1, -1, 7, -1, 5, -1, 3, -1],
    bassSound: "reese",
    drums: (s) => ({
      kick: s === 0 || s === 10,
      snare: s === 4 || s === 12 ? 0.28 : s === 15 ? 0.06 : 0,
      hat: s % 2 === 0 ? 0.09 : 0.04,
    }),
    arp: [0, 2, 1, 3, 0, 2, 1, 3],
    hook: [
      [19, -1, -1, -1, 17, -1, -1, -1, 15, -1, -1, -1, 12, -1, -1, -1],
      [14, -1, -1, -1, 15, -1, -1, -1, 17, -1, -1, -1, -1, -1, -1, -1],
      [19, -1, -1, -1, 22, -1, -1, -1, 24, -1, -1, -1, 22, -1, 19, -1],
      [17, -1, -1, -1, -1, -1, -1, -1, 14, -1, -1, -1, -1, -1, -1, -1],
    ],
    hookFrom: 4,
    leadBase: 52,
    lead: "pluck",
    pad: true,
  },
];

export const SONG_NAMES = SONGS.map((s) => s.name);

const LS_SONG = "pepe-rally/song";
const savedSong = () => {
  try {
    const n = Number(localStorage.getItem(LS_SONG));
    return Number.isInteger(n) && n >= 0 && n < SONGS.length ? n : 0;
  } catch {
    return 0;
  }
};
/** The track that will play (before the audio has started). */
export const currentSongName = () => SONGS[savedSong()].name;
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class RaceMusic {
  private out: GainNode;
  private synth: GainNode;
  private timer = 0;
  private nextTime = 0;
  private step = 0;
  private noise: AudioBuffer;
  private drive: WaveShaperNode;
  private playing = false;
  /** Index into SONGS. */
  song = 0;

  constructor(
    private ctx: AudioContext,
    dest: AudioNode,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 1;
    this.out.connect(dest);
    // A gentle low-pass keeps the synths warm rather than piercing.
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 5200;
    this.synth = ctx.createGain();
    this.synth.gain.value = 0.9;
    this.synth.connect(tone).connect(this.out);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Soft clipping for the 808.
    this.drive = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(2.2 * x);
    }
    this.drive.curve = curve;
    this.drive.connect(this.synth);
    this.song = savedSong();
  }

  get name() {
    return SONGS[this.song].name;
  }

  private get sixteenth() {
    return 60 / SONGS[this.song].bpm / 4;
  }

  play() {
    this.stop();
    this.playing = true;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  /** Skip to the next track; returns its name. */
  next() {
    this.song = (this.song + 1) % SONGS.length;
    try {
      localStorage.setItem(LS_SONG, String(this.song));
    } catch {
      /* ignore */
    }
    if (this.playing) this.play();
    return this.name;
  }

  stop() {
    this.playing = false;
    clearInterval(this.timer);
    this.timer = 0;
  }

  get isPlaying() {
    return this.playing;
  }

  private schedule() {
    const song = SONGS[this.song];
    while (this.nextTime < this.ctx.currentTime + 0.12) {
      this.playStep(song, this.step, this.nextTime);
      this.nextTime += this.sixteenth;
      this.step = (this.step + 1) % (song.prog.length * 16);
    }
  }

  private playStep(song: Song, i: number, t: number) {
    const bar = Math.floor(i / 16);
    const s = i % 16;
    const chord = song.prog[bar];
    const third = chord.minor ? 3 : 4;
    const tones = [0, third, 7, 12];
    const st = this.sixteenth;
    const d = song.drums(s, bar);
    if (d.kick) this.kick(t, song.bassSound === "808" ? 0.6 : 0.5);
    if (d.snare) this.snare(t, d.snare);
    if (d.hat) this.hat(t, d.hat, d.open ? 0.12 : 0.04);
    const b = song.bass[s];
    if (b >= 0) this.bass(song.bassSound, midi(chord.root - 12 + b), t, st);
    if (song.arp && s % 2 === 0) this.pluck(midi(chord.root + 12 + tones[song.arp[(s / 2) % 8]]), t, 0.05);
    if (song.pad && s === 0) for (const n of [0, third, 7]) this.pad(midi(chord.root + 12 + n), t, st * 16);
    if (bar >= song.hookFrom) {
      const row = song.hook[(bar - song.hookFrom) % song.hook.length];
      const n = row[s];
      if (n >= 0) this.lead(song.lead, midi(song.leadBase + n), t, st);
    }
  }

  private env(t: number, peak: number, attack: number, decay: number, to: AudioNode = this.synth) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(to);
    return g;
  }

  private kick(t: number, vol: number) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    o.connect(this.env(t, vol, 0.003, 0.22));
    o.start(t);
    o.stop(t + 0.3);
  }

  private snare(t: number, vol: number) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1800;
    n.connect(f).connect(this.env(t, vol, 0.002, 0.16));
    n.start(t);
    n.stop(t + 0.2);
  }

  private hat(t: number, vol: number, dur: number) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 7500;
    n.connect(f).connect(this.env(t, vol, 0.001, dur));
    n.start(t);
    n.stop(t + dur + 0.02);
  }

  private bass(kind: Song["bassSound"], freq: number, t: number, st: number) {
    if (kind === "808") {
      // A deep sine that slides down into the note, softly driven.
      const o = this.ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(freq * 1.5, t);
      o.frequency.exponentialRampToValueAtTime(freq, t + 0.06);
      o.connect(this.env(t, 0.42, 0.005, st * 2.6, this.drive));
      o.start(t);
      o.stop(t + st * 3);
      return;
    }
    const voices = kind === "reese" ? [-14, 14] : [0];
    for (const det of voices) {
      const o = this.ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = freq;
      o.detune.value = det;
      const f = this.ctx.createBiquadFilter();
      f.type = "lowpass";
      f.Q.value = 4;
      f.frequency.setValueAtTime(kind === "reese" ? 700 : 900, t);
      f.frequency.exponentialRampToValueAtTime(220, t + st * 0.9);
      const len = kind === "reese" ? st * 2.4 : st * 0.95;
      o.connect(f).connect(this.env(t, 0.16 / voices.length, 0.004, len));
      o.start(t);
      o.stop(t + len + 0.03);
    }
  }

  private pluck(freq: number, t: number, vol: number) {
    const o = this.ctx.createOscillator();
    o.type = "square";
    o.frequency.value = freq;
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 2600;
    o.connect(f).connect(this.env(t, vol, 0.003, 0.12));
    o.start(t);
    o.stop(t + 0.16);
  }

  private pad(freq: number, t: number, dur: number) {
    for (const det of [-6, 6]) {
      const o = this.ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = freq;
      o.detune.value = det;
      const f = this.ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 1100;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.022, t + 0.15);
      g.gain.setValueAtTime(0.022, t + dur - 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f).connect(g).connect(this.synth);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
  }

  private lead(kind: Song["lead"], freq: number, t: number, st: number) {
    if (kind === "cowbell") {
      // Two square waves a fifth-ish apart through a band-pass: a tuned cowbell.
      const f = this.ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = freq * 2;
      f.Q.value = 2.5;
      f.connect(this.env(t, 0.16, 0.002, st * 1.6));
      for (const ratio of [1, 1.48]) {
        const o = this.ctx.createOscillator();
        o.type = "square";
        o.frequency.value = freq * ratio;
        o.connect(f);
        o.start(t);
        o.stop(t + st * 2);
      }
      return;
    }
    if (kind === "supersaw") {
      const g = this.env(t, 0.06, 0.008, st * 1.4);
      const f = this.ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 4200;
      f.connect(g);
      for (const det of [-18, -7, 0, 7, 18]) {
        const o = this.ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = freq;
        o.detune.value = det;
        o.connect(f);
        o.start(t);
        o.stop(t + st * 1.6);
      }
      return;
    }
    if (kind === "pluck") {
      this.pluck(freq, t, 0.08);
      return;
    }
    const o = this.ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = freq;
    const v = this.ctx.createOscillator();
    v.frequency.value = 5.5;
    const vg = this.ctx.createGain();
    vg.gain.value = freq * 0.006;
    v.connect(vg).connect(o.frequency);
    o.connect(this.env(t, 0.1, 0.01, st * 1.8));
    o.start(t);
    v.start(t);
    o.stop(t + st * 2);
    v.stop(t + st * 2);
  }

  dispose() {
    this.stop();
    this.out.disconnect();
    this.drive.disconnect();
  }
}
