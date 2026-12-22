/**
 * Runs one race: reads the keys, steps the simulation 60 times a second,
 * moves the camera and draws the frame. Ghost cars replay saved runs alongside.
 */
import * as THREE from "three";
import { Track } from "./sim/track";
import { Car, DT, HZ, KEY_DOWN, KEY_LEFT, KEY_RESPAWN, KEY_RIGHT, KEY_UP, forwardSpeed, locate, newCar, speedOf, step } from "./sim/car";
import { buildCar, CarModel } from "./carModel";
import { buildWorld, World } from "./world";
import type { Practice } from "./timing";
import { TouchKeys } from "./touch";
import { RallyAudio } from "./audio";
import { botKeys } from "./sim/bot";

/** Test builds only (VITE_RALLY_TEST=1): ?autopilot lets the browser tests drive a whole run. */
const AUTOPILOT = import.meta.env.VITE_RALLY_TEST === "1" && location.hash.includes("autopilot");

export interface GhostRun {
  id: string;
  label: string;
  color: string;
  inputs: Uint8Array;
  /** Group replay: a clearly visible car that keeps rolling after its finish. */
  strong?: boolean;
}

export interface Hud {
  phase: "countdown" | "racing" | "finished";
  countdown: number;
  /** Seconds of recorded approach left before the player takes over. */
  approach: number;
  ticks: number;
  /** The time without the parts redone from a checkpoint; null until the first respawn. */
  copium: number | null;
  speed: number;
  cp: number;
  wrongWay: boolean;
  progress: number;
  x: number;
  z: number;
  heading: number;
  ghosts: { id: string; x: number; z: number; color: string }[];
  /** Steps since the start, still counting after the finish (group replay). */
  clock: number;
}

export interface RaceEvents {
  hud: (h: Hud) => void;
  split: (k: number, ticks: number, speed: number, copium: number | null) => void;
  finish: (ticks: number, inputs: Uint8Array, splits: number[], speeds: number[], copium: { ticks: number; respawns: number } | null) => void;
  /** `total` is the whole lap this would have made; null when practice stopped before the finish. */
  practiceFinish?: (elapsed: number, total: number | null) => void;
  exit: () => void;
  /** Asked on every restart, so a new personal best becomes the ghost straight away. */
  ghosts?: () => GhostRun[];
  /** G was pressed: show or hide all ghosts. */
  toggleGhosts?: () => void;
}

/** A small floating name tag above a ghost. */
function nameTag(label: string, color: string): THREE.Sprite {
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 112;
  const g = cv.getContext("2d")!;
  g.font = "bold 56px sans-serif";
  const w = Math.min(500, g.measureText(label).width + 70);
  const x0 = (512 - w) / 2;
  g.fillStyle = "rgba(10,20,35,0.78)";
  g.beginPath();
  g.roundRect(x0, 10, w, 92, 46);
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.arc(x0 + 42, 56, 16, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#ffffff";
  g.textBaseline = "middle";
  g.fillText(label, x0 + 68, 58, w - 80);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.5 });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(2.3, 0.5, 1);
  sp.position.set(0, 2.25, 0);
  sp.renderOrder = 10;
  return sp;
}

const ramp = (a: number, b: number, x: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));

const KEYMAP: Record<string, number> = {
  KeyW: KEY_UP,
  ArrowUp: KEY_UP,
  KeyS: KEY_DOWN,
  ArrowDown: KEY_DOWN,
  KeyA: KEY_LEFT,
  ArrowLeft: KEY_LEFT,
  KeyD: KEY_RIGHT,
  ArrowRight: KEY_RIGHT,
};

const COUNTDOWN = 3;

interface Snap {
  x: number;
  y: number;
  z: number;
  heading: number;
  dist: number;
  steer: number;
}

const snap = (c: Car, prevDist: number): Snap => ({ x: c.x, y: c.y, z: c.z, heading: c.heading, dist: prevDist, steer: c.steer });

class Runner {
  car: Car;
  prev: Snap;
  cur: Snap;
  dist = 0;
  constructor(
    public track: Track,
    public model: CarModel,
  ) {
    this.car = newCar(track);
    this.prev = snap(this.car, 0);
    this.cur = this.prev;
  }
  reset() {
    this.car = newCar(this.track);
    this.dist = 0;
    this.prev = snap(this.car, 0);
    this.cur = this.prev;
  }
  tick(keys: number) {
    this.prev = this.cur;
    const respawns = this.car.respawns;
    step(this.track, this.car, keys);
    this.dist += forwardSpeed(this.car) * DT;
    this.cur = snap(this.car, this.dist);
    // Jump straight to the checkpoint instead of sliding there.
    if (this.car.respawns > respawns) this.prev = this.cur;
  }
  /** Place the 3D model between the last two steps. */
  pose(a: number) {
    const p = this.prev;
    const c = this.cur;
    const x = p.x + (c.x - p.x) * a;
    const y = p.y + (c.y - p.y) * a;
    const z = p.z + (c.z - p.z) * a;
    const hd = p.heading + (c.heading - p.heading) * a;
    const g = this.model.group;
    g.position.set(x, y, z);
    const at = locate(this.track, x, z, this.car.seg);
    const dirDiff = hd - at.heading;
    let pitch = Math.atan(at.grade * Math.cos(dirDiff));
    if (!this.car.ground) pitch = Math.atan2(this.car.vy, Math.max(4, speedOf(this.car))) * 0.6;
    // No lean from steering while airborne on rules that don't allow steering in the air.
    const lean = this.car.ground || this.track.rules < 6 ? this.car.steer * Math.min(1, speedOf(this.car) / 40) * 0.05 : 0;
    const roll = Math.atan(at.bank * Math.cos(dirDiff)) - lean;
    g.rotation.order = "YZX";
    g.rotation.set(roll, -hd, pitch);
    this.model.animate(p.dist + (c.dist - p.dist) * a, p.steer + (c.steer - p.steer) * a);
    return { x, y, z, heading: hd };
  }
}

export class RallyRace {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private world: World;
  private me: Runner;
  /** Group replay: the driver the camera is on (null = the main car). */
  private followId: string | null = null;
  private meTag: THREE.Sprite | null = null;
  private ghosts: { run: GhostRun; r: Runner; done: boolean; tag: THREE.Sprite }[] = [];
  private keys = 0;
  /** Go back to the last checkpoint on the next step. */
  private respawning = false;
  readonly touch = new TouchKeys();
  /** Show the ghost cars (the G key / ghost button). */
  ghostsOn = true;
  private inputs: number[] = [];
  /** Steps since the start, still counting after the main car has finished (group replay). */
  private replayTicks = 0;
  private practice: Practice | null = null;
  /** Ticks already lost to respawns when practice took over. */
  private practiceLost = 0;
  private phase: Hud["phase"] = "countdown";
  private countdownT = 0;
  private lastBeep = -1;
  private acc = 0;
  private last = 0;
  private raf = 0;
  private hudT = 0;
  private wrongT = 0;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camDir = new THREE.Vector3(1, 0, 0);
  private shake = 0;
  private alive = true;
  private ro: ResizeObserver;
  audio = new RallyAudio();

  constructor(
    private host: HTMLElement,
    private track: Track,
    private paint: HTMLCanvasElement,
    private livery: { accent: string; rims: string },
    private events: RaceEvents,
    ghosts: GhostRun[] = [],
    /** Watch mode: drive the car from a saved run instead of the keyboard. */
    private replay: Uint8Array | null = null,
    /** Group replay: the name and colour of the main car, shown on a tag like the others. */
    private mainDriver: { label: string; color: string } | null = null,
  ) {
    const quality = navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4 ? "low" : "high";
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === "high" ? 2 : 1.25));
    this.renderer.shadowMap.enabled = quality === "high";
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    host.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.3, 6000);
    this.world = buildWorld(track, this.scene, quality);
    this.renderer.toneMappingExposure = this.world.exposure;

    const model = buildCar(paint);
    model.setAccent(livery.accent);
    model.setRims(livery.rims);
    this.scene.add(model.group);
    this.me = new Runner(track, model);
    if (mainDriver) {
      this.meTag = nameTag(mainDriver.label, mainDriver.color);
      model.group.add(this.meTag);
    }
    if (!events.ghosts) this.setGhosts(ghosts);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKey);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibility);
    this.restart();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  /** Swap the ghost cars (e.g. after a new personal best). Takes effect on the next restart. */
  setGhosts(runs: GhostRun[]) {
    for (const g of this.ghosts) {
      this.scene.remove(g.r.model.group);
      g.r.model.dispose();
      g.tag.material.map?.dispose();
      g.tag.material.dispose();
    }
    this.ghosts = runs.map((run) => {
      const cv = document.createElement("canvas");
      cv.width = cv.height = 8;
      const ctx = cv.getContext("2d")!;
      ctx.fillStyle = run.color;
      ctx.fillRect(0, 0, 8, 8);
      const m = buildCar(cv);
      m.setAccent("#ffffff");
      m.setGhost(run.id !== this.followId, run.color);
      const tag = nameTag(run.label, run.color);
      m.group.add(tag);
      this.scene.add(m.group);
      return { run, r: new Runner(this.track, m), done: false, tag };
    });
  }

  /** Group replay: put the camera on another driver (null = the main car). */
  follow(id: string | null) {
    this.followId = id;
    this.me.model.setGhost(id !== null, this.mainDriver?.color);
    for (const g of this.ghosts) g.r.model.setGhost(g.run.id !== id, g.run.color);
    this.placeCameraBehind();
  }

  /** The car the camera and the speedometer are on. */
  private get focus(): Runner {
    return (this.followId !== null && this.ghosts.find((g) => g.run.id === this.followId)?.r) || this.me;
  }

  /**
   * Ask for the ghosts again right now (e.g. the #1 run finished loading) and
   * fast-forward them to where the race is, so they appear in the right place.
   */
  refreshGhosts() {
    if (this.practice) return;
    const fresh = this.events.ghosts?.();
    if (!fresh) return;
    this.setGhosts(fresh);
    if (this.phase === "countdown") return;
    const now = this.me.car.tick;
    for (const g of this.ghosts) {
      while (g.r.car.tick < now && !g.done) {
        const k = g.r.car.tick < g.run.inputs.length ? g.run.inputs[g.r.car.tick] : 0;
        g.r.tick(k);
        if (g.r.car.finished !== null) g.done = true;
      }
    }
  }

  pressControl(pointer: number, bit: number) {
    this.touch.press(pointer, bit);
    this.audio.start();
  }

  practise(attempt: Practice | null) {
    if (this.replay) return;
    this.practice = attempt;
    this.restart();
  }

  /** Back to the last checkpoint with the clock running; before the first one, start over. */
  respawn() {
    if (this.replay || this.phase !== "racing") return;
    this.audio.start();
    const c = this.me.car;
    // In practice, only gates passed since taking over count.
    if (!c.atCp || (this.practice && c.nextCp <= this.practice.sector.index)) this.restart();
    else this.respawning = true;
  }

  restart() {
    this.touch.clear();
    this.respawning = false;
    this.practiceLost = 0;
    const fresh = this.practice
      ? [{ id: "previous", label: "Last run", color: "#22d3ee", inputs: this.practice.inputs }]
      : this.events.ghosts?.();
    if (fresh) this.setGhosts(fresh);
    this.me.reset();
    for (const g of this.ghosts) {
      g.r.reset();
      g.done = false;
    }
    this.inputs = [];
    this.replayTicks = 0;
    this.phase = "countdown";
    this.countdownT = 0;
    this.lastBeep = -1;
    this.acc = 0;
    this.wrongT = 0;
    // Recreate the exact speed, line and steering of the attempt. Play the
    // final three seconds in real time so the driver can anticipate the gate.
    if (this.practice && this.practice.sector.start > 0) {
      const seek = this.practice.sector.start - HZ * 3;
      for (let i = 0; i < seek; i++) {
        this.me.tick(this.practice.inputs[i]);
        for (const g of this.ghosts) g.r.tick(this.practice.inputs[i]);
      }
      this.phase = "racing";
    }
    this.world.setStartLights(this.phase === "racing" ? 4 : 0);
    for (let k = 0; k < this.track.checkpoints.length; k++) this.world.markCheckpoint(k, k < this.me.car.nextCp);
    this.placeCameraBehind();
  }

  private placeCameraBehind() {
    const c = this.focus.car;
    this.camDir.set(Math.cos(c.heading), 0, Math.sin(c.heading));
    this.camPos
      .set(c.x, c.y, c.z)
      .addScaledVector(this.camDir, -13)
      .add(new THREE.Vector3(0, 5.5, 0));
    this.camLook.set(c.x, c.y + 1.2, c.z).addScaledVector(this.camDir, 5);
  }

  private onKey = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    // Leave scroll keys and activation of the results buttons to the browser.
    if (this.phase === "finished" && e.type === "keydown" && (KEYMAP[e.code] || (target?.tagName === "BUTTON" && e.code === "Enter"))) return;
    const bit = KEYMAP[e.code];
    if (bit) {
      e.preventDefault();
      if (e.type === "keydown") this.keys |= bit;
      else this.keys &= ~bit;
      this.audio.start();
      return;
    }
    if (e.type !== "keydown" || e.repeat) return;
    if (e.code === "KeyR" || (e.code === "Enter" && this.phase === "finished")) {
      e.preventDefault();
      this.audio.start();
      this.restart();
    } else if (e.code === "KeyF" && !e.ctrlKey && !e.metaKey) {
      this.respawn();
    } else if (e.code === "KeyG") {
      this.events.toggleGhosts?.();
    } else if (e.code === "Escape") {
      this.events.exit();
    }
  };

  private onVisibility = () => {
    if (document.hidden) this.onBlur();
  };

  private onBlur = () => {
    this.keys = 0;
    this.touch.clear();
  };

  private resize() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private frame = (now: number) => {
    if (!this.alive) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;

    if (this.phase === "countdown") {
      this.countdownT += dt;
      const n = Math.floor(this.countdownT);
      if (n !== this.lastBeep && n < COUNTDOWN) {
        this.lastBeep = n;
        this.world.setStartLights(n + 1);
        this.audio.beep(false);
      }
      if (this.countdownT >= COUNTDOWN) {
        this.phase = "racing";
        this.world.setStartLights(4);
        this.audio.beep(true);
        this.acc = 0;
      }
    } else {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= DT && steps < 8) {
        this.acc -= DT;
        steps++;
        this.simStep();
      }
      if (steps === 8) this.acc = 0;
    }

    const a = this.phase === "countdown" ? 1 : Math.min(1, this.acc / DT);
    const main = this.focus;
    let p = this.me.pose(a);
    for (const g of this.ghosts) {
      const gp = g.r.pose(a);
      if (g.r === main) p = gp;
    }
    for (const g of this.ghosts) {
      g.r.model.group.visible = g.run.strong || (this.ghostsOn && !g.done);
      if (g.r !== main) this.fadeGhost(g.r, g.tag, main, !!g.run.strong);
      else g.tag.material.opacity = 0;
    }
    if (this.meTag) {
      if (this.me === main) this.meTag.material.opacity = 0;
      else this.fadeGhost(this.me, this.meTag, main, true);
    }
    this.updateCamera(p, dt);
    this.world.updateSnow(this.camera, dt);
    this.world.sun.position.set(p.x, p.y, p.z).addScaledVector(this.world.sunDir, 140);
    this.world.sun.target.position.set(p.x, p.y, p.z);

    const c = main.car;
    const keys = main === this.me ? this.controls() : KEY_UP;
    if (this.phase === "racing") this.audio.engine(speedOf(c), keys & KEY_UP ? 1 : 0, !c.ground);
    else if (this.phase === "countdown") this.audio.engine(0, keys & KEY_UP ? 1 : 0, false);
    else this.audio.engine(speedOf(c) * 0.5, 0, false);

    this.renderer.render(this.scene, this.camera);

    this.hudT += dt;
    if (this.hudT > 1 / 20) {
      this.hudT = 0;
      this.events.hud({
        phase: this.phase,
        countdown: Math.max(0, COUNTDOWN - this.countdownT),
        approach: Math.max(0, (this.practice?.sector.start ?? 0) - c.tick) / HZ,
        ticks: this.practice
          ? Math.max(0, (this.me.car.exact ?? c.tick) - this.practice.sector.start - (c.lost - this.practiceLost))
          : (this.me.car.exact ?? c.tick),
        copium: (this.practice ? this.practice.sector.end > this.practice.sector.index : this.me.car.respawns)
          ? (this.me.car.exact ?? this.me.car.tick) - this.me.car.lost
          : null,
        speed: speedOf(c),
        cp: c.nextCp,
        wrongWay: this.wrongT > 0.8,
        progress: Math.max(0, Math.min(1, c.s / this.track.finish)),
        x: c.x,
        z: c.z,
        heading: c.heading,
        ghosts: [
          ...this.ghosts
            .filter((g) => g.r !== main && (g.run.strong || (this.ghostsOn && !g.done)))
            .map((g) => ({ id: g.run.id, x: g.r.car.x, z: g.r.car.z, color: g.run.color })),
          ...(this.me === main ? [] : [{ id: "main", x: this.me.car.x, z: this.me.car.z, color: this.mainDriver?.color ?? "#ffffff" }]),
        ],
        clock: this.replayTicks,
      });
    }
  };

  /**
   * A ghost is faint by nature: a bit clearer far ahead so you can chase it, and just a
   * breath of a car when you drive through it, so it never hides the road (or vanishes).
   */
  private fadeGhost(r: Runner, tag: THREE.Sprite, main: Runner, strong: boolean) {
    const d = r.model.group.position.distanceTo(main.model.group.position);
    const near = ramp(1, 14, d);
    r.model.setGhostOpacity(strong ? 0.4 + 0.45 * near : 0.13 + 0.17 * near);
    tag.material.opacity = strong ? 0.35 + 0.55 * near : 0.5 * ramp(5, 16, d);
  }

  private controls() {
    const c = this.me.car;
    if (this.replay) return this.replay[c.tick] ?? 0;
    if (this.practice && c.tick < this.practice.sector.start) return this.practice.inputs[c.tick];
    if (AUTOPILOT && this.phase === "racing") return botKeys(this.track, c);
    return this.keys | this.touch.bits;
  }

  private simStep() {
    const c = this.me.car;
    const racing = this.phase === "racing";
    if (this.practice && !racing) return;
    const keys = this.respawning ? KEY_RESPAWN : this.controls();
    this.respawning = false;
    if (racing && !this.practice) this.inputs.push(keys);
    const before = c.nextCp;
    const main = this.focus.car;
    const respawns = main.respawns;
    this.me.tick(racing ? keys : 0);
    if (this.phase !== "countdown") this.replayTicks++;
    for (const g of this.ghosts) {
      if (g.done && !g.run.strong) continue;
      const k = g.r.car.tick < g.run.inputs.length ? g.run.inputs[g.r.car.tick] : 0;
      g.r.tick(k);
      if (g.r.car.finished !== null) g.done = true;
    }
    if (main.respawns > respawns) {
      this.shake = 0;
      this.placeCameraBehind();
    }
    if (c.bump > 3) {
      this.shake = Math.min(1, c.bump / 14);
      this.audio.bump(c.bump);
    }
    if (c.landed > 6) {
      this.shake = Math.min(1, c.landed / 18);
      this.audio.bump(c.landed * 0.8);
    }
    // Driving the wrong way?
    const th = this.track.h[c.seg];
    const along = c.vx * Math.cos(th) + c.vz * Math.sin(th);
    this.wrongT = along < -3 ? this.wrongT + DT : 0;

    if (racing && c.nextCp > before) {
      for (let k = before; k < c.nextCp; k++) {
        this.world.markCheckpoint(k, true);
        if (!this.practice && k < this.track.checkpoints.length - 1) {
          this.events.split(k, c.exactSplits[k], c.splitSpeeds[k], c.respawns ? c.exactSplits[k] - c.lost : null);
        } else if (this.practice && k >= this.practice.sector.index && k < this.practice.sector.end) {
          // On the way to the finish: where the whole lap would stand here.
          this.events.split(k, c.exactSplits[k] - c.lost, c.splitSpeeds[k], null);
        }
      }
      // Even at the finish line, practice can never reach full-run submission.
      if (this.practice) {
        const { index, end, start } = this.practice.sector;
        if (c.nextCp === index) {
          this.practiceLost = c.lost;
          this.audio.beep(true);
        }
        if (c.nextCp > end) {
          this.phase = "finished";
          this.touch.clear();
          const elapsed = (c.exact ?? c.exactSplits[end]) - start - (c.lost - this.practiceLost);
          this.events.practiceFinish?.(elapsed, c.exact === null ? null : c.exact - c.lost);
        }
        return;
      }
      if (c.finished !== null) {
        this.phase = "finished";
        this.touch.clear();
        const ticks = c.exact ?? c.finished;
        const copium = c.respawns ? { ticks: ticks - c.lost, respawns: c.respawns } : null;
        this.events.finish(ticks, Uint8Array.from(this.inputs), [...c.exactSplits], [...c.splitSpeeds], copium);
      }
    }
  }

  private updateCamera(p: { x: number; y: number; z: number; heading: number }, dt: number) {
    const c = this.focus.car;
    const sp = speedOf(c);
    // Follow the direction of travel when moving fast, the nose when slow.
    const want = new THREE.Vector3(Math.cos(p.heading), 0, Math.sin(p.heading));
    if (sp > 6 && forwardSpeed(c) > 0) want.lerp(new THREE.Vector3(c.vx / sp, 0, c.vz / sp), 0.35).normalize();
    this.camDir.lerp(want, 1 - Math.exp(-dt * 4.5)).normalize();
    const back = 8.6 + sp * 0.035;
    const up = 3.6 + sp * 0.012;
    const target = new THREE.Vector3(p.x, p.y, p.z).addScaledVector(this.camDir, -back);
    target.y = Math.max(p.y + up, target.y + up);
    this.camPos.lerp(target, 1 - Math.exp(-dt * 7));
    const look = new THREE.Vector3(p.x, p.y + 1.1, p.z).addScaledVector(this.camDir, 7);
    this.camLook.lerp(look, 1 - Math.exp(-dt * 12));
    this.camera.position.copy(this.camPos);
    if (this.shake > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.5;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.5;
      this.shake *= Math.exp(-dt * 8);
    }
    this.camera.lookAt(this.camLook);
    const fov = 58 + Math.min(10, sp * 0.16);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * (1 - Math.exp(-dt * 3));
      this.camera.updateProjectionMatrix();
    }
  }

  /** Refresh the paint texture (after painting). */
  paintChanged() {
    this.me.model.texture.needsUpdate = true;
  }

  get ticksPerSecond() {
    return HZ;
  }

  dispose() {
    this.alive = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKey);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.ro.disconnect();
    this.audio.dispose();
    this.world.dispose();
    this.me.model.dispose();
    this.meTag?.material.map?.dispose();
    this.meTag?.material.dispose();
    this.setGhosts([]);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
