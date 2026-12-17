/**
 * Race music, made live with Web Audio (no audio files): an original,
 * up-tempo loop at 150 BPM. Four-on-the-floor kick, offbeat hats, a driving
 * sixteenth-note bass, a bright arpeggio and a lead hook that comes in on the
 * second half of the loop.
 *
 * Players can also pick a music file from their own device instead. That file
 * is only played in their browser: it's never uploaded.
 */

const BPM = 150;
const STEP = 60 / BPM / 4; // one sixteenth note
const BARS = 8;

// Chords per bar (root MIDI note + minor/major), i–VI–III–VII in A minor, twice.
const PROG: { root: number; minor: boolean }[] = [
  { root: 45, minor: true }, // A
  { root: 41, minor: false }, // F
  { root: 48, minor: false }, // C
  { root: 43, minor: false }, // G
  { root: 45, minor: true },
  { root: 41, minor: false },
  { root: 48, minor: false },
  { root: 43, minor: false },
];
// Bass rhythm in sixteenths: root octave jumps for drive.
const BASS = [0, 0, 12, 0, 0, 12, 0, 12, 0, 0, 12, 0, 0, 12, 7, 12];
// Lead hook (scale steps over A natural minor, -1 = rest), bars 5–8.
const HOOK = [
  [12, -1, 10, -1, 12, -1, 15, -1, 14, -1, 12, -1, 10, -1, 7, -1],
  [8, -1, 10, -1, 12, -1, 8, -1, 7, -1, 5, -1, 7, -1, -1, -1],
  [7, -1, 10, -1, 12, -1, 15, -1, 17, -1, 15, -1, 12, -1, 10, -1],
  [14, -1, 12, -1, 10, -1, 11, -1, 14, -1, -1, -1, 19, -1, -1, -1],
];

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class RaceMusic {
  private out: GainNode;
  private synth: GainNode;
  private timer = 0;
  private nextTime = 0;
  private step = 0;
  private noise: AudioBuffer;
  private file: HTMLAudioElement | null = null;
  private fileNode: MediaElementAudioSourceNode | null = null;
  private playing = false;

  constructor(
    private ctx: AudioContext,
    dest: AudioNode,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 1;
    this.out.connect(dest);
    // A gentle low-pass keeps the synth warm rather than piercing.
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 5200;
    this.synth = ctx.createGain();
    this.synth.gain.value = 0.9;
    this.synth.connect(tone).connect(this.out);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  /** Play our own track, or the player's file if they picked one. */
  play(fileUrl: string | null) {
    this.stop();
    this.playing = true;
    if (fileUrl) {
      const a = new Audio(fileUrl);
      a.loop = true;
      this.file = a;
      this.fileNode = this.ctx.createMediaElementSource(a);
      const g = this.ctx.createGain();
      g.gain.value = 0.7;
      this.fileNode.connect(g).connect(this.out);
      void a.play().catch(() => {});
      return;
    }
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  stop() {
    this.playing = false;
    clearInterval(this.timer);
    this.timer = 0;
    if (this.file) {
      this.file.pause();
      this.file.src = "";
      this.fileNode?.disconnect();
      this.file = null;
      this.fileNode = null;
    }
  }

  get isPlaying() {
    return this.playing;
  }

  private schedule() {
    while (this.nextTime < this.ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += STEP;
      this.step = (this.step + 1) % (BARS * 16);
    }
  }

  private playStep(i: number, t: number) {
    const bar = Math.floor(i / 16);
    const s = i % 16;
    const chord = PROG[bar];
    const third = chord.minor ? 3 : 4;
    // Drums
    if (s % 4 === 0) this.kick(t);
    if (s === 4 || s === 12) this.snare(t);
    if (s % 4 === 2) this.hat(t, 0.11, 0.09);
    else if (s % 2 === 1) this.hat(t, 0.035, 0.03);
    // Bass
    this.bass(midi(chord.root - 12 + BASS[s]), t);
    // Arpeggio: chord tones climbing, two octaves up
    const arp = [0, third, 7, 12, 7, third, 0, 7];
    if (s % 2 === 0) this.pluck(midi(chord.root + 12 + arp[(s / 2) % 8]), t, 0.05);
    // Pad on each bar
    if (s === 0) for (const n of [0, third, 7]) this.pad(midi(chord.root + 12 + n), t, STEP * 16);
    // Lead hook on the second half of the loop
    if (bar >= 4) {
      const n = HOOK[bar - 4][s];
      if (n >= 0) this.lead(midi(57 + n), t);
    }
  }

  private env(t: number, peak: number, attack: number, decay: number) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(this.synth);
    return g;
  }

  private kick(t: number) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    o.connect(this.env(t, 0.5, 0.003, 0.22));
    o.start(t);
    o.stop(t + 0.3);
  }

  private snare(t: number) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1800;
    n.connect(f).connect(this.env(t, 0.22, 0.002, 0.16));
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

  private bass(freq: number, t: number) {
    const o = this.ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = freq;
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 4;
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(220, t + STEP * 0.9);
    o.connect(f).connect(this.env(t, 0.16, 0.004, STEP * 0.95));
    o.start(t);
    o.stop(t + STEP + 0.02);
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

  private lead(freq: number, t: number) {
    const o = this.ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = freq;
    const v = this.ctx.createOscillator();
    v.frequency.value = 5.5;
    const vg = this.ctx.createGain();
    vg.gain.value = freq * 0.006;
    v.connect(vg).connect(o.frequency);
    o.connect(this.env(t, 0.1, 0.01, STEP * 1.8));
    o.start(t);
    v.start(t);
    o.stop(t + STEP * 2);
    v.stop(t + STEP * 2);
  }

  dispose() {
    this.stop();
    this.out.disconnect();
  }
}

/** The music file a player picked this visit (kept in memory only, never uploaded). */
let ownTrack: { url: string; name: string } | null = null;
export const getOwnTrack = () => ownTrack;
export function setOwnTrack(file: File | null) {
  if (ownTrack) URL.revokeObjectURL(ownTrack.url);
  ownTrack = file ? { url: URL.createObjectURL(file), name: file.name.replace(/\.[^.]+$/, "") } : null;
}
