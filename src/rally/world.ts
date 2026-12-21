/**
 * Everything you see around the road: snowy hills, pine forest, mountains,
 * snowbanks with marker poles, corner arrows, checkpoint arches and falling snow.
 * Purely visual; the race itself only uses the track data.
 */
import * as THREE from "three";
import { Track, DS } from "./sim/track";
import { themeFor } from "./themes";

const SNOW = new THREE.Color("#f5f8ff");
const SNOW_SHADE = new THREE.Color("#d9e5f5");

function rand(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth value noise for the hills. */
function makeNoise(seed: number) {
  const r = rand(seed);
  const N = 256;
  const perm = new Uint8Array(N * 2);
  const vals = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    perm[i] = i;
    vals[i] = r();
  }
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < N; i++) perm[N + i] = perm[i];
  const v = (x: number, z: number) => vals[perm[(perm[x & 255] + z) & 255]];
  const s = (t: number) => t * t * (3 - 2 * t);
  const noise = (x: number, z: number) => {
    const xi = Math.floor(x);
    const zi = Math.floor(z);
    const fx = s(x - xi);
    const fz = s(z - zi);
    const a = v(xi, zi);
    const b = v(xi + 1, zi);
    const c = v(xi, zi + 1);
    const d = v(xi + 1, zi + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
  return (x: number, z: number) => {
    let sum = 0;
    let amp = 1;
    let f = 1;
    for (let o = 0; o < 4; o++) {
      sum += (noise(x * f, z * f) - 0.5) * amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return sum;
  };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Road surface position at sample i, sideways offset lat. */
function roadPoint(t: Track, i: number, lat: number, lift = 0) {
  const h = t.h[i];
  return new THREE.Vector3(t.x[i] - Math.sin(h) * lat, t.y[i] - t.bank[i] * lat + lift, t.z[i] + Math.cos(h) * lat);
}

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export interface World {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  /** Direction towards the sun (or moon), for placing the shadow light. */
  sunDir: THREE.Vector3;
  /** The theme's tone-mapping exposure. */
  exposure: number;
  /** Start lights: 0 = all off, 1..3 red lamps, 4 = green. */
  setStartLights: (n: number) => void;
  updateSnow: (camera: THREE.Camera, dt: number) => void;
  /** Light up a checkpoint arch once it's passed. */
  markCheckpoint: (k: number, passed: boolean) => void;
  dispose: () => void;
}

export function buildWorld(t: Track, scene: THREE.Scene, quality: "high" | "low" = "high"): World {
  const group = new THREE.Group();
  scene.add(group);
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => {
    disposables.push(x);
    return x;
  };
  const r = rand(t.sceneSeed);
  const noise = makeNoise(t.sceneSeed);
  const th = themeFor(t.day);
  const HORIZON = new THREE.Color(th.horizon);
  const ZENITH = new THREE.Color(th.zenith);
  const SUN_DIR = new THREE.Vector3(...th.sunDir).normalize();

  // ---------- Sky, fog and light ----------
  scene.background = HORIZON.clone();
  scene.fog = th.fogDensity ? new THREE.FogExp2(HORIZON.clone(), th.fogDensity) : new THREE.Fog(HORIZON.clone(), th.fogNear, th.fogFar);
  const skyGeo = keep(new THREE.SphereGeometry(5000, 32, 16));
  const skyMat = keep(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: ZENITH },
        bottom: { value: HORIZON },
        sunDir: { value: SUN_DIR },
        glow: { value: new THREE.Vector3(...th.glow) },
        stars: { value: th.stars },
        aurora: { value: th.aurora },
        time: { value: 0 },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 glow;
        uniform float stars; uniform float aurora; uniform float time; varying vec3 vDir;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float h = max(d.y, 0.0);
          vec3 c = mix(bottom, top, pow(h, 0.55));
          float s = max(dot(d, sunDir), 0.0);
          c += glow * (pow(s, 12.0) * 0.45 + pow(s, 600.0) * 2.0);
          if (stars > 0.0) {
            vec3 cell = floor(d * 260.0);
            float st = step(0.9975, hash(cell));
            c += vec3(st) * stars * smoothstep(0.02, 0.1, h) * (0.6 + 0.4 * sin(time * 2.0 + hash(cell) * 40.0));
          }
          if (aurora > 0.0) {
            float a = atan(d.z, d.x);
            float wave = sin(a * 3.0 + time * 0.07) * 0.06 + sin(a * 7.0 - time * 0.11) * 0.03;
            float band = exp(-pow((h - 0.24 - wave) * 5.5, 2.0));
            float curtain = 0.55 + 0.45 * sin(a * 40.0 + sin(a * 11.0 + time * 0.3) * 3.0);
            vec3 ac = mix(vec3(0.1, 0.95, 0.55), vec3(0.55, 0.3, 0.95), smoothstep(0.2, 0.42, h + wave));
            c += ac * band * curtain * 0.7 * aurora * smoothstep(0.02, 0.07, h);
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  group.add(sky);

  const hemi = new THREE.HemisphereLight(th.hemiSky, th.hemiGround, th.hemiIntensity);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(th.sunColor, th.sunIntensity);
  sun.castShadow = quality === "high";
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -45;
  sc.right = 45;
  sc.top = 45;
  sc.bottom = -45;
  sc.near = 1;
  sc.far = 260;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  group.add(sun);
  group.add(sun.target);

  // ---------- Where is the road? A coarse grid over the whole area ----------
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let meanY = 0;
  for (let i = 0; i < t.n; i++) {
    minX = Math.min(minX, t.x[i]);
    maxX = Math.max(maxX, t.x[i]);
    minZ = Math.min(minZ, t.z[i]);
    maxZ = Math.max(maxZ, t.z[i]);
    meanY += t.y[i] / t.n;
  }
  const M = 420;
  const CELL = quality === "high" ? 6 : 9;
  const ox = minX - M;
  const oz = minZ - M;
  const gw = Math.ceil((maxX - minX + 2 * M) / CELL) + 1;
  const gh = Math.ceil((maxZ - minZ + 2 * M) / CELL) + 1;
  const dist = new Float32Array(gw * gh).fill(1e9);
  const near = new Int32Array(gw * gh).fill(-1);
  const sumY = new Float32Array(gw * gh);
  const sumW = new Float32Array(gw * gh);
  const R = 140;
  const rc = Math.ceil(R / CELL);
  for (let i = 0; i < t.n; i += 2) {
    const cx = Math.round((t.x[i] - ox) / CELL);
    const cz = Math.round((t.z[i] - oz) / CELL);
    for (let dz = -rc; dz <= rc; dz++) {
      const gz = cz + dz;
      if (gz < 0 || gz >= gh) continue;
      for (let dx = -rc; dx <= rc; dx++) {
        const gx = cx + dx;
        if (gx < 0 || gx >= gw) continue;
        const px = ox + gx * CELL - t.x[i];
        const pz = oz + gz * CELL - t.z[i];
        const d2 = px * px + pz * pz;
        if (d2 > R * R) continue;
        const k = gz * gw + gx;
        const d = Math.sqrt(d2);
        if (d < dist[k]) {
          dist[k] = d;
          near[k] = i;
        }
        const w = 1 / (d2 + 400);
        sumY[k] += w * t.y[i];
        sumW[k] += w;
      }
    }
  }
  const maxHalf = t.w.reduce((a, b) => Math.max(a, b), 0) / 2;
  const heights = new Float32Array(gw * gh);
  for (let gz = 0; gz < gh; gz++)
    for (let gx = 0; gx < gw; gx++) {
      const k = gz * gw + gx;
      const x = ox + gx * CELL;
      const z = oz + gz * CELL;
      const base = (sumY[k] + 1e-6 * meanY) / (sumW[k] + 1e-6);
      const d = dist[k];
      const far = smooth(40, 420, d);
      let natural = base + noise(x / 90, z / 90) * (3 + far * 40) + far * far * 30 * (0.6 + noise(x / 400 + 7, z / 400));
      natural += smooth(160, 420, d) * 18;
      let y = natural;
      const half = near[k] >= 0 ? t.w[near[k]] / 2 : 0;
      if (near[k] >= 0 && d < half + 30) {
        const i = near[k];
        const h = t.h[i];
        const lat = -(x - t.x[i]) * Math.sin(h) + (z - t.z[i]) * Math.cos(h);
        const road = t.y[i] - t.bank[i] * Math.max(-half, Math.min(half, lat)) - 0.45;
        y = road + (natural - road) * smooth(half + 2, half + 30, d);
      }
      heights[k] = y;
    }
  const groundAt = (x: number, z: number) => {
    const fx = Math.max(0, Math.min(gw - 1.001, (x - ox) / CELL));
    const fz = Math.max(0, Math.min(gh - 1.001, (z - oz) / CELL));
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const ax = fx - ix;
    const az = fz - iz;
    const k = iz * gw + ix;
    const a = heights[k] + (heights[k + 1] - heights[k]) * ax;
    const b = heights[k + gw] + (heights[k + gw + 1] - heights[k + gw]) * ax;
    return a + (b - a) * az;
  };
  const roadDist = (x: number, z: number) => {
    const gx = Math.round((x - ox) / CELL);
    const gz = Math.round((z - oz) / CELL);
    if (gx < 0 || gz < 0 || gx >= gw || gz >= gh) return 1e9;
    return dist[gz * gw + gx];
  };

  // ---------- Terrain ----------
  {
    const geo = keep(new THREE.PlaneGeometry((gw - 1) * CELL, (gh - 1) * CELL, gw - 1, gh - 1));
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    // PlaneGeometry rows run from -z to +z after the rotation, columns -x to +x.
    for (let gz = 0; gz < gh; gz++)
      for (let gx = 0; gx < gw; gx++) {
        const v = gz * gw + gx;
        const x = ox + gx * CELL;
        const z = oz + gz * CELL;
        pos.setXYZ(v, x, heights[v], z);
        const n = noise(x / 25 + 3, z / 25);
        c.copy(SNOW).lerp(SNOW_SHADE, Math.min(1, Math.max(0, 0.35 + n * 1.4)));
        colors.set([c.r, c.g, c.b], v * 3);
      }
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    for (let v = 0; v < pos.count; v++) {
      const steep = 1 - nrm.getY(v);
      if (steep > 0.42) {
        c.setRGB(colors[v * 3], colors[v * 3 + 1], colors[v * 3 + 2]).lerp(new THREE.Color("#9aa3b2"), Math.min(0.85, (steep - 0.42) * 2.5));
        colors.set([c.r, c.g, c.b], v * 3);
      }
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const mat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // ---------- Road ----------
  const roadTex = keep(
    canvasTexture(256, 1024, (g) => {
      g.fillStyle = "#4a5060";
      g.fillRect(0, 0, 256, 1024);
      // Grit and a dusting of snow.
      for (let i = 0; i < 9000; i++) {
        const v = 60 + Math.random() * 60;
        g.fillStyle = `rgba(${v},${v + 4},${v + 14},${0.5})`;
        g.fillRect(Math.random() * 256, Math.random() * 1024, 2, 2);
      }
      for (let i = 0; i < 1800; i++) {
        const x = Math.random() < 0.6 ? (Math.random() < 0.5 ? Math.random() * 40 : 216 + Math.random() * 40) : Math.random() * 256;
        g.fillStyle = `rgba(235,242,255,${0.25 + Math.random() * 0.4})`;
        g.beginPath();
        g.arc(x, Math.random() * 1024, 1 + Math.random() * 3, 0, 6.3);
        g.fill();
      }
      // Tyre tracks.
      g.fillStyle = "rgba(30,33,42,0.35)";
      for (const x of [70, 96, 160, 186]) g.fillRect(x, 0, 12, 1024);
      // Edge lines and centre dashes.
      g.fillStyle = "#f4f6fb";
      g.fillRect(10, 0, 8, 1024);
      g.fillRect(238, 0, 8, 1024);
      g.fillStyle = "#f5c542";
      for (let y = 0; y < 1024; y += 256) g.fillRect(124, y, 8, 128);
    }),
  );
  roadTex.wrapS = THREE.ClampToEdgeWrapping;
  roadTex.wrapT = THREE.RepeatWrapping;
  {
    // Several strips across, so the surface follows the banking where the road widens or twists.
    const n = t.n;
    const across = 8;
    const row = across + 1;
    const pos = new Float32Array(n * row * 3);
    const uv = new Float32Array(n * row * 2);
    for (let i = 0; i < n; i++) {
      const w = t.w[i] / 2 + 0.3;
      const v = (i * DS) / 16;
      for (let k = 0; k < row; k++) {
        const p = roadPoint(t, i, -w + (2 * w * k) / across, 0.02);
        pos.set([p.x, p.y, p.z], (i * row + k) * 3);
        uv.set([k / across, v], (i * row + k) * 2);
      }
    }
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++)
      for (let k = 0; k < across; k++) {
        const a = i * row + k;
        idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
      }
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = keep(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.75, metalness: 0.0 }));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // ---------- Strip helper (kerbs, ramp stripes, finish line) ----------
  type Lat = number | ((i: number) => number);
  const strip = (i0: number, i1: number, from: Lat, to: Lat, lift: number, color: (i: number) => THREE.Color) => {
    const lat = (l: Lat, i: number) => (typeof l === "number" ? l : l(i));
    const pos: number[] = [];
    const col: number[] = [];
    for (let i = Math.max(0, i0); i < Math.min(t.n - 1, i1); i++) {
      const c = color(i);
      const a = roadPoint(t, i, lat(from, i), lift);
      const b = roadPoint(t, i, lat(to, i), lift);
      const cc = roadPoint(t, i + 1, lat(from, i + 1), lift);
      const d = roadPoint(t, i + 1, lat(to, i + 1), lift);
      for (const p of [a, b, cc, b, d, cc]) {
        pos.push(p.x, p.y, p.z);
        col.push(c.r, c.g, c.b);
      }
    }
    return { pos, col };
  };
  const stripMesh = (parts: { pos: number[]; col: number[] }[]) => {
    const pos = parts.flatMap((p) => p.pos);
    const col = parts.flatMap((p) => p.col);
    if (!pos.length) return;
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    group.add(m);
  };
  const RED = new THREE.Color("#d93a3a");
  const WHITE = new THREE.Color("#f6f7fb");
  const YELLOW = new THREE.Color("#f5c542");
  const BLACK = new THREE.Color("#22242b");
  const CARVE_A = new THREE.Color("#4fc3f0");
  const CARVE_B = new THREE.Color("#8fdcf8");
  const CARVE_EDGE = new THREE.Color("#0b7fb8");
  const POWDER_A = new THREE.Color("#eef3fb");
  const POWDER_B = new THREE.Color("#d3deee");
  {
    const parts: { pos: number[]; col: number[] }[] = [];
    for (const turn of t.turns) {
      if (turn.radius > 130) continue;
      const i0 = Math.floor((turn.s0 - 8) / DS);
      const i1 = Math.ceil((turn.s1 + 8) / DS);
      const hw = (i: number) => t.w[i] / 2;
      const kerb = (i: number) => (Math.floor(i / 1) % 2 ? RED : WHITE);
      parts.push(strip(i0, i1, (i) => hw(i) - 0.9, hw, 0.06, kerb));
      parts.push(strip(i0, i1, (i) => -hw(i), (i) => -hw(i) + 0.9, 0.06, kerb));
    }
    // Carve lanes: groomed ice-blue stripes along the outside. Deep snow: a white patch on the inside.
    for (const lane of t.lanes) {
      const i0 = Math.ceil(lane.s0 / DS);
      const i1 = Math.floor(lane.s1 / DS);
      const edge = (off: number) => (i: number) => lane.side * (t.w[i] / 2 - off);
      if (lane.kind === "carve") {
        const n = 11;
        for (let k = 0; k < n; k++) {
          const c = k === n - 1 ? CARVE_EDGE : k % 2 ? CARVE_A : CARVE_B;
          parts.push(strip(i0, i1, edge((k * lane.width) / n), edge(((k + 1) * lane.width) / n), 0.055, () => c));
        }
      } else {
        const n = 6;
        for (let k = 0; k < n; k++)
          parts.push(
            strip(i0, i1, edge((k * lane.width) / n), edge(((k + 1) * lane.width) / n), 0.055, (i) => ((i * 7 + k * 5) % 11 < 4 ? POWDER_B : POWDER_A)),
          );
      }
    }
    // Jump ramps: yellow and black.
    for (const lip of t.jumps) {
      const i0 = Math.floor((lip - 16) / DS);
      const i1 = Math.floor(lip / DS);
      parts.push(strip(i0, i1, (i) => -t.w[i] / 2, (i) => t.w[i] / 2, 0.05, (i) => (i % 2 ? YELLOW : BLACK)));
    }
    // Finish line: checkered.
    {
      const i = Math.floor(t.finish / DS);
      const cells = 12;
      const hw = t.w[i] / 2;
      for (let row = 0; row < 2; row++)
        for (let k = 0; k < cells; k++) {
          const l0 = -hw + (k * 2 * hw) / cells;
          const l1 = -hw + ((k + 1) * 2 * hw) / cells;
          parts.push(strip(i + row, i + row + 1, l0, l1, 0.07, () => ((k + row) % 2 ? BLACK : WHITE)));
        }
    }
    stripMesh(parts);
  }

  // ---------- Crash barriers along both edges: red and white blocks ----------
  {
    const H = 0.8;
    const T = 0.4;
    const pos: number[] = [];
    const col: number[] = [];
    const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, cc: THREE.Color) => {
      for (const p of [a, b, c, b, d, c]) {
        pos.push(p.x, p.y, p.z);
        col.push(cc.r, cc.g, cc.b);
      }
    };
    const shade = new THREE.Color();
    for (let i = 0; i < t.n - 1; i++) {
      const base = Math.floor(i / 2) % 2 ? RED : WHITE;
      for (const side of [-1, 1]) {
        const l0 = side * (t.w[i] / 2);
        const l1 = side * (t.w[i] / 2 + T);
        const m0 = side * (t.w[i + 1] / 2);
        const m1 = side * (t.w[i + 1] / 2 + T);
        // Inner face (towards the road), top, outer face: [lat at i, lat at i+1, height] for each edge.
        const faces: [[number, number, number], [number, number, number], number][] = [
          [[l0, m0, 0], [l0, m0, H], 1],
          [[l0, m0, H], [l1, m1, H], 0.92],
          [[l1, m1, H], [l1, m1, 0], 0.75],
        ];
        for (const [[ai, an, ah], [bi, bn, bh], k] of faces) {
          const a = roadPoint(t, i, ai, ah - 0.05);
          const b = roadPoint(t, i, bi, bh - 0.05);
          const c = roadPoint(t, i + 1, an, ah - 0.05);
          const d = roadPoint(t, i + 1, bn, bh - 0.05);
          shade.copy(base).multiplyScalar(k);
          if (side > 0) quad(a, b, c, d, shade);
          else quad(b, a, d, c, shade);
        }
      }
    }
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }));
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = quality === "high";
    m.receiveShadow = true;
    group.add(m);
  }

  // ---------- Snowbanks behind the barriers ----------
  {
    const prof: [number, number][] = [
      [0.45, -0.1],
      [0.8, 0.5],
      [1.3, 0.9],
      [2.0, 1.05],
      [2.8, 0.7],
      [3.7, 0.1],
      [4.7, -0.6],
    ];
    const n = t.n;
    const P = prof.length;
    for (const side of [-1, 1]) {
      const pos = new Float32Array(n * P * 3);
      const col = new Float32Array(n * P * 3);
      const c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const hw = t.w[i] / 2;
        const wobble = 0.15 * Math.sin(i * 0.7 + side) + 0.12 * Math.sin(i * 0.23);
        for (let k = 0; k < P; k++) {
          const [o, hgt] = prof[k];
          const lat = side * (hw + o);
          const p = roadPoint(t, i, lat, hgt * (1 + wobble));
          pos.set([p.x, p.y, p.z], (i * P + k) * 3);
          c.copy(SNOW).lerp(SNOW_SHADE, k === 0 ? 0.6 : 0.1 + 0.2 * Math.abs(wobble));
          col.set([c.r, c.g, c.b], (i * P + k) * 3);
        }
      }
      const idx: number[] = [];
      for (let i = 0; i < n - 1; i++)
        for (let k = 0; k < P - 1; k++) {
          const a = i * P + k;
          const b = a + P;
          if (side > 0) idx.push(a, a + 1, b, a + 1, b + 1, b);
          else idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      const geo = keep(new THREE.BufferGeometry());
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = true;
      group.add(m);
    }
  }

  // ---------- Marker poles: orange with a black tip, every 16 m both sides ----------
  {
    const geo = keep(new THREE.CylinderGeometry(0.07, 0.08, 1.9, 6, 3));
    geo.translate(0, 0.95, 0);
    const pc = new Float32Array(geo.attributes.position.count * 3);
    for (let v = 0; v < geo.attributes.position.count; v++) {
      const y = geo.attributes.position.getY(v);
      const cc = y > 1.5 ? new THREE.Color("#1d1f24") : new THREE.Color("#ff7a1a");
      pc.set([cc.r, cc.g, cc.b], v * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(pc, 3));
    const mat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: 0x331100 }));
    const every = 8;
    const count = Math.floor(t.n / every) * 2;
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const m4 = new THREE.Matrix4();
    let k = 0;
    for (let i = 0; i < t.n; i += every)
      for (const side of [-1, 1]) {
        if (k >= count) break;
        const p = roadPoint(t, i, side * (t.w[i] / 2 + 1.5), 0.8);
        m4.makeTranslation(p.x, p.y, p.z);
        inst.setMatrixAt(k++, m4);
      }
    inst.count = k;
    inst.castShadow = true;
    group.add(inst);
  }

  // ---------- Corner arrows on the outside of each bend ----------
  {
    const arrow = (dir: number, bg: string, fg: string) =>
      keep(
        canvasTexture(256, 160, (g) => {
          g.fillStyle = bg;
          g.fillRect(0, 0, 256, 160);
          g.fillStyle = fg;
          for (const off of [-60, 30]) {
            g.beginPath();
            const x = 128 + off * dir;
            g.moveTo(x - 30 * dir, 18);
            g.lineTo(x + 30 * dir, 80);
            g.lineTo(x - 30 * dir, 142);
            g.lineTo(x - 2 * dir, 142);
            g.lineTo(x + 58 * dir, 80);
            g.lineTo(x - 2 * dir, 18);
            g.closePath();
            g.fill();
          }
          g.strokeStyle = fg;
          g.lineWidth = 10;
          g.strokeRect(5, 5, 246, 150);
        }),
      );
    const boardGeo = keep(new THREE.PlaneGeometry(2.4, 1.5));
    const postGeo = keep(new THREE.BoxGeometry(0.12, 1.6, 0.12));
    postGeo.translate(0, 0.8, 0);
    const postMat = keep(new THREE.MeshStandardMaterial({ color: 0x55585f, roughness: 0.6 }));
    const kinds = new Map<string, { mat: THREE.Material; list: THREE.Matrix4[] }>();
    const posts: THREE.Matrix4[] = [];
    for (const turn of t.turns) {
      const tight = turn.radius < 70;
      const key = `${turn.dir}|${tight}`;
      if (!kinds.has(key)) {
        const tex = tight ? arrow(turn.dir, "#d62828", "#ffffff") : arrow(turn.dir, "#ffffff", "#1d1f24");
        kinds.set(key, {
          mat: keep(
            new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25, side: THREE.DoubleSide }),
          ),
          list: [],
        });
      }
      const list = kinds.get(key)!.list;
      const span = turn.s1 - turn.s0 + 30;
      const gap = turn.hard ? Math.max(6, span / 12) : Math.max(10, span / 9);
      for (let s = turn.s0 - 24; s <= turn.s1 - 4; s += gap) {
        const i = Math.max(0, Math.min(t.n - 1, Math.round(s / DS)));
        const h = t.h[i];
        const p = roadPoint(t, i, -turn.dir * (t.w[i] / 2 + 3.6), 0);
        p.y = Math.max(p.y, groundAt(p.x, p.z));
        const rotY = Math.atan2(-Math.cos(h), -Math.sin(h));
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
        list.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y + 2.2, p.z), q, new THREE.Vector3(1, 1, 1)));
        posts.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(1, 1, 1)));
      }
    }
    for (const { mat, list } of kinds.values()) {
      const inst = new THREE.InstancedMesh(boardGeo, mat, list.length);
      list.forEach((m, i) => inst.setMatrixAt(i, m));
      inst.castShadow = true;
      group.add(inst);
    }
    const pi = new THREE.InstancedMesh(postGeo, postMat, posts.length);
    posts.forEach((m, i) => pi.setMatrixAt(i, m));
    group.add(pi);

    // A big yellow warning before each of the day's tricky spots, on both sides.
    const warn = (label: string) =>
      keep(
        canvasTexture(512, 256, (g) => {
          g.fillStyle = "#ffd23f";
          g.fillRect(0, 0, 512, 256);
          g.strokeStyle = "#1d1f24";
          g.lineWidth = 14;
          g.strokeRect(8, 8, 496, 240);
          g.fillStyle = "#1d1f24";
          g.beginPath();
          g.moveTo(110, 40);
          g.lineTo(190, 190);
          g.lineTo(30, 190);
          g.closePath();
          g.fill();
          g.fillStyle = "#ffd23f";
          g.font = "bold 110px sans-serif";
          g.textAlign = "center";
          g.fillText("!", 110, 178);
          g.fillStyle = "#1d1f24";
          g.font = "bold 66px sans-serif";
          g.fillText(label, 350, 150);
        }),
      );
    const signGeo = keep(new THREE.PlaneGeometry(4.2, 2.1));
    const signMats = new Map<string, THREE.Material>();
    const hard = t.turns.filter((x) => x.hard);
    for (let k = 0; k < hard.length; k++) {
      const turn = hard[k];
      if (k > 0 && turn.s0 - hard[k - 1].s1 < 40) continue; // second half of an S-bend
      const next = hard[k + 1];
      const label = turn.kind
        ? { hairpin: "HAIRPIN", sbend: "S-BEND", tightens: "TIGHTENS", square: "SHARP" }[turn.kind]
        : next && next.s0 - turn.s1 < 40
          ? "S-BEND"
          : "HAIRPIN";
      if (!signMats.has(label)) {
        const tex = warn(label);
        signMats.set(
          label,
          keep(
            new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3, roughness: 0.4, side: THREE.DoubleSide }),
          ),
        );
      }
      const i = Math.max(0, Math.round((turn.s0 - 60) / DS));
      const h = t.h[i];
      for (const side of [-1, 1]) {
        const p = roadPoint(t, i, side * (t.w[i] / 2 + 3.2), 0);
        p.y = Math.max(p.y, groundAt(p.x, p.z));
        const rotY = Math.atan2(-Math.cos(h), -Math.sin(h));
        const sign = new THREE.Mesh(signGeo, signMats.get(label)!);
        sign.position.set(p.x, p.y + 2.6, p.z);
        sign.rotation.y = rotY;
        sign.castShadow = true;
        group.add(sign);
        for (const off of [-1.6, 1.6]) {
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(p.x, p.y, p.z);
          post.rotation.y = rotY;
          post.translateX(off);
          post.scale.y = 1.1;
          group.add(post);
        }
      }
    }
  }

  // ---------- Arches: start gantry, checkpoints, finish ----------
  const arches: THREE.MeshStandardMaterial[] = [];
  const startLamps: THREE.MeshStandardMaterial[] = [];
  const banner = (text: string, bg: string, fg: string, checker = false) =>
    keep(
      canvasTexture(1024, 160, (g) => {
        g.fillStyle = bg;
        g.fillRect(0, 0, 1024, 160);
        if (checker)
          for (let x = 0; x < 1024; x += 40)
            for (let y = 0; y < 160; y += 40) {
              if ((x / 40 + y / 40) % 2) continue;
              g.fillStyle = "#1d1f24";
              g.fillRect(x, y, 40, 40);
            }
        g.fillStyle = fg;
        g.font = "900 104px system-ui, sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        if (checker) {
          g.fillStyle = "#ffffff";
          g.fillRect(250, 22, 524, 116);
          g.fillStyle = "#1d1f24";
        }
        g.fillText(text, 512, 86);
      }),
    );
  const arch = (s: number, color: string, text: string, bannerBg: string, checker = false) => {
    const i = Math.max(0, Math.min(t.n - 1, Math.round(s / DS)));
    const h = t.h[i];
    const span = t.w[i] / 2 + 1.6;
    const rotY = Math.atan2(-Math.cos(h), -Math.sin(h));
    const g = new THREE.Group();
    g.position.set(t.x[i], t.y[i], t.z[i]);
    g.rotation.y = rotY;
    const mat = keep(new THREE.MeshStandardMaterial({ color, roughness: 0.45, emissive: color, emissiveIntensity: 0.08 }));
    arches.push(mat);
    const torus = keep(new THREE.TorusGeometry(span, 0.75, 14, 40, Math.PI));
    const m = new THREE.Mesh(torus, mat);
    m.castShadow = true;
    g.add(m);
    const tex = banner(text, bannerBg, "#ffffff", checker);
    const bmat = keep(
      new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.2 }),
    );
    const b = new THREE.Mesh(keep(new THREE.PlaneGeometry(span * 1.2, span * 0.19)), bmat);
    b.position.set(0, span * 0.82, 0);
    g.add(b);
    group.add(g);
    return g;
  };
  // Start gantry with three lamps.
  {
    const g = arch(14, "#2b3a55", "PEPE RALLY", "#2b3a55");
    for (let k = 0; k < 4; k++) {
      const mat = keep(new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0x000000, roughness: 0.3 }));
      startLamps.push(mat);
      const lamp = new THREE.Mesh(keep(new THREE.SphereGeometry(0.42, 16, 12)), mat);
      lamp.position.set((k - 1.5) * 1.3, (t.w[0] / 2 + 1.6) * 0.62, 0.3);
      g.add(lamp);
    }
  }
  t.checkpoints.forEach((s, k) => {
    if (k === t.checkpoints.length - 1) arch(s, "#e63946", "FINISH", "#ffffff", true);
    else arch(s, "#2ec4b6", `CHECKPOINT ${k + 1}`, "#1b8a80");
  });

  // ---------- Jump warning signs ----------
  {
    const tex = keep(
      canvasTexture(256, 256, (g) => {
        g.translate(128, 128);
        g.rotate(Math.PI / 4);
        g.fillStyle = "#1d1f24";
        g.fillRect(-86, -86, 172, 172);
        g.fillStyle = "#f5c542";
        g.fillRect(-76, -76, 152, 152);
        g.rotate(-Math.PI / 4);
        g.fillStyle = "#1d1f24";
        g.font = "900 72px system-ui, sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("JUMP", 0, 6);
      }),
    );
    const mat = keep(
      new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: 0.2,
      }),
    );
    const geo = keep(new THREE.PlaneGeometry(3, 3));
    for (const lip of t.jumps)
      for (const side of [-1, 1]) {
        const i = Math.max(0, Math.round((lip - 60) / DS));
        const h = t.h[i];
        const p = roadPoint(t, i, side * (t.w[i] / 2 + 3.5), 0);
        p.y = Math.max(p.y, groundAt(p.x, p.z));
        const m = new THREE.Mesh(geo, mat);
        m.position.set(p.x, p.y + 2.6, p.z);
        m.rotation.y = Math.atan2(-Math.cos(h), -Math.sin(h));
        group.add(m);
      }
  }

  // ---------- Pine trees and rocks ----------
  const scatter = (count: number, minD: number, keepFar: number) => {
    const out: THREE.Vector3[] = [];
    let tries = 0;
    while (out.length < count && tries < count * 12) {
      tries++;
      const x = ox + r() * (gw - 1) * CELL;
      const z = oz + r() * (gh - 1) * CELL;
      const d = roadDist(x, z);
      if (d < minD) continue;
      if (d > 120 && r() > keepFar) continue;
      out.push(new THREE.Vector3(x, groundAt(x, z), z));
    }
    return out;
  };
  {
    // One pine: trunk plus three snowy tiers, merged with vertex colours.
    const parts: THREE.BufferGeometry[] = [];
    const trunk = new THREE.CylinderGeometry(0.22, 0.3, 1.6, 6);
    trunk.translate(0, 0.8, 0);
    parts.push(trunk);
    for (let k = 0; k < 3; k++) {
      const cone = new THREE.ConeGeometry(2.3 - k * 0.55, 2.8 - k * 0.3, 9);
      cone.translate(0, 2.2 + k * 1.65, 0);
      parts.push(cone);
    }
    const geoms = parts.map((p) => p.toNonIndexed());
    const total = geoms.reduce((a, gg) => a + gg.attributes.position.count, 0);
    const pos = new Float32Array(total * 3);
    const col = new Float32Array(total * 3);
    let off = 0;
    const bark = new THREE.Color("#5b3f2a");
    const pine = new THREE.Color(th.pine);
    const pineDark = new THREE.Color(th.pineDark);
    geoms.forEach((gg, gi) => {
      gg.computeVertexNormals();
      const p = gg.attributes.position;
      const nn = gg.attributes.normal;
      for (let v = 0; v < p.count; v++) {
        pos.set([p.getX(v), p.getY(v), p.getZ(v)], (off + v) * 3);
        let cc: THREE.Color;
        if (gi === 0) cc = bark;
        else {
          // Snow on the upward faces and the tips.
          const up = nn.getY(v);
          const tierTop = p.getY(v) > 2.2 + (gi - 1) * 1.65 + 0.4;
          cc = up > 0.45 && tierTop ? SNOW : up > 0.35 ? pine : pineDark;
        }
        col.set([cc.r, cc.g, cc.b], (off + v) * 3);
      }
      off += p.count;
    });
    parts.forEach((p) => p.dispose());
    geoms.forEach((p) => p.dispose());
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }));
    const spots = scatter(Math.round((quality === "high" ? 2600 : 1200) * th.trees), maxHalf + th.treeGap, 0.35);
    const inst = new THREE.InstancedMesh(geo, mat, spots.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    spots.forEach((p, i) => {
      const s = 1 + r() * 1.6;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
      m4.compose(p.clone().setY(p.y - 0.3), q, new THREE.Vector3(s, s * (0.9 + r() * 0.5), s));
      inst.setMatrixAt(i, m4);
    });
    inst.castShadow = quality === "high";
    inst.receiveShadow = true;
    group.add(inst);
  }
  {
    const geo = keep(new THREE.DodecahedronGeometry(1, 0));
    const p = geo.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let v = 0; v < p.count; v++) {
      const cc = p.getY(v) > 0.35 ? SNOW : new THREE.Color("#7d828c");
      col.set([cc.r, cc.g, cc.b], v * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }));
    const spots = scatter(Math.round(260 * th.rocks), maxHalf + 6, 0.4);
    const inst = new THREE.InstancedMesh(geo, mat, spots.length);
    const m4 = new THREE.Matrix4();
    spots.forEach((pp, i) => {
      const s = 0.6 + r() * 2.2;
      m4.compose(pp, new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)), new THREE.Vector3(s * 1.3, s * 0.8, s));
      inst.setMatrixAt(i, m4);
    });
    inst.castShadow = true;
    group.add(inst);
  }

  // ---------- Snowmen cheering along the road ----------
  {
    const snowMat = keep(new THREE.MeshStandardMaterial({ color: SNOW, roughness: 0.9 }));
    const coal = keep(new THREE.MeshStandardMaterial({ color: 0x1d1f24 }));
    const carrot = keep(new THREE.MeshStandardMaterial({ color: 0xff7a1a }));
    const ball = keep(new THREE.SphereGeometry(1, 14, 10));
    const nose = keep(new THREE.ConeGeometry(0.09, 0.5, 8));
    nose.rotateZ(-Math.PI / 2);
    const scarfGeo = keep(new THREE.TorusGeometry(0.42, 0.1, 6, 16));
    scarfGeo.rotateX(Math.PI / 2);
    const scarfMat = keep(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.8 }));
    const N = 14;
    for (let k = 0; k < N; k++) {
      const s = 60 + (k / N) * (t.finish - 80) + r() * 40;
      const i = Math.min(t.n - 1, Math.round(s / DS));
      const side = r() < 0.5 ? -1 : 1;
      const p = roadPoint(t, i, side * (t.w[i] / 2 + 6 + r() * 4), 0);
      p.y = groundAt(p.x, p.z);
      const g = new THREE.Group();
      g.position.copy(p);
      // Face the road.
      g.rotation.y = Math.atan2(side * Math.cos(t.h[i]), side * Math.sin(t.h[i]));
      const sizes = [0.9, 0.65, 0.45];
      let y = 0;
      for (const sz of sizes) {
        const b = new THREE.Mesh(ball, snowMat);
        b.scale.setScalar(sz);
        y += sz * 0.85;
        b.position.y = y;
        y += sz * 0.75;
        b.castShadow = true;
        g.add(b);
      }
      const n = new THREE.Mesh(nose, carrot);
      n.position.set(0.55, y - 0.5, 0);
      g.add(n);
      for (const e of [-0.16, 0.16]) {
        const eye = new THREE.Mesh(ball, coal);
        eye.scale.setScalar(0.06);
        eye.position.set(0.38, y - 0.33, e);
        g.add(eye);
      }
      const scarf = new THREE.Mesh(scarfGeo, scarfMat);
      scarf.position.y = y - 0.86;
      g.add(scarf);
      group.add(g);
    }
  }

  // ---------- Cabins with warm lit windows (some themes) ----------
  if (th.cabins > 0) {
    const wood = keep(new THREE.MeshStandardMaterial({ color: 0x6b4428, roughness: 0.9 }));
    const roofMat = keep(new THREE.MeshStandardMaterial({ color: SNOW, roughness: 0.85 }));
    const glass = keep(new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xffa53a, emissiveIntensity: 1.6 }));
    const body = keep(new THREE.BoxGeometry(5.5, 3.2, 4.4));
    body.translate(0, 1.6, 0);
    const roof = keep(new THREE.ConeGeometry(4.4, 2.4, 4));
    roof.rotateY(Math.PI / 4);
    roof.scale(1.15, 1, 0.95);
    roof.translate(0, 4.4, 0);
    const chimney = keep(new THREE.BoxGeometry(0.6, 1.6, 0.6));
    chimney.translate(1.4, 4.8, 0.6);
    const win = keep(new THREE.PlaneGeometry(1.0, 0.9));
    for (let k = 0; k < th.cabins; k++) {
      const s = 120 + (k / th.cabins) * (t.finish - 160) + r() * 50;
      const i = Math.min(t.n - 1, Math.round(s / DS));
      const side = r() < 0.5 ? -1 : 1;
      const p = roadPoint(t, i, side * (t.w[i] / 2 + 16 + r() * 16), 0);
      if (roadDist(p.x, p.z) < t.w[i] / 2 + 12) continue;
      p.y = groundAt(p.x, p.z) - 0.2;
      const g = new THREE.Group();
      g.position.copy(p);
      g.rotation.y = Math.atan2(side * Math.cos(t.h[i]), side * Math.sin(t.h[i])) + Math.PI / 2;
      const b = new THREE.Mesh(body, wood);
      b.castShadow = true;
      b.receiveShadow = true;
      g.add(b, new THREE.Mesh(roof, roofMat), new THREE.Mesh(chimney, wood));
      // Two windows on the side facing the road, one on each end.
      for (const [x, z, ry] of [
        [-1.3, 2.21, 0],
        [1.3, 2.21, 0],
        [2.76, 0, Math.PI / 2],
        [-2.76, 0, -Math.PI / 2],
      ] as const) {
        const w = new THREE.Mesh(win, glass);
        w.position.set(x, 1.8, z * -side);
        w.rotation.y = ry + (side > 0 ? Math.PI : 0);
        g.add(w);
      }
      group.add(g);
    }
  }

  // ---------- Distant mountains ----------
  if (th.mountains) {
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const rad = Math.max(maxX - minX, maxZ - minZ) / 2 + th.mountainGap;
    const geo = keep(new THREE.ConeGeometry(1, 1, 7, 3));
    geo.translate(0, 0.5, 0);
    const p = geo.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let v = 0; v < p.count; v++) {
      const cc = p.getY(v) > 0.55 ? new THREE.Color("#f7f9ff") : new THREE.Color(th.mountainBase);
      col.set([cc.r, cc.g, cc.b], v * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, fog: false }));
    const N = 46;
    const inst = new THREE.InstancedMesh(geo, mat, N);
    const m4 = new THREE.Matrix4();
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2 + r() * 0.1;
      const d = rad + r() * 700;
      const hgt = th.mountainHeight[0] + r() * (th.mountainHeight[1] - th.mountainHeight[0]);
      const w = hgt * (0.9 + r() * 0.6);
      m4.compose(
        new THREE.Vector3(cx + Math.cos(a) * d, meanY - 40, cz + Math.sin(a) * d),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6),
        new THREE.Vector3(w, hgt, w),
      );
      inst.setMatrixAt(k, m4);
    }
    group.add(inst);
  }

  // ---------- Falling snow around the camera ----------
  const FLAKES = Math.max(1, Math.round((quality === "high" ? 3500 : 1500) * th.flakes));
  const box = 90;
  const snowPos = new Float32Array(FLAKES * 3);
  for (let i = 0; i < FLAKES; i++) snowPos.set([(r() - 0.5) * box, r() * 50, (r() - 0.5) * box], i * 3);
  const snowGeo = keep(new THREE.BufferGeometry());
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const flakeTex = keep(
    canvasTexture(32, 32, (g) => {
      const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grd.addColorStop(0, "rgba(255,255,255,1)");
      grd.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grd;
      g.fillRect(0, 0, 32, 32);
    }),
  );
  const snowMat = keep(new THREE.PointsMaterial({ size: th.flakeSize, map: flakeTex, transparent: true, depthWrite: false, opacity: 0.9 }));
  const flakes = new THREE.Points(snowGeo, snowMat);
  flakes.frustumCulled = false;
  group.add(flakes);
  let snowTime = 0;
  const updateSnow = (cam: THREE.Camera, dt: number) => {
    snowTime += dt;
    skyMat.uniforms.time.value = snowTime;
    const p = snowGeo.attributes.position as THREE.BufferAttribute;
    const arr = p.array as Float32Array;
    const c = cam.position;
    for (let i = 0; i < FLAKES; i++) {
      let x = arr[i * 3];
      let y = arr[i * 3 + 1];
      let z = arr[i * 3 + 2];
      y -= dt * (2.2 + (i % 7) * 0.25) * th.flakeFall;
      x += Math.sin(snowTime * 0.8 + i) * dt * 0.6 + th.wind * dt;
      // Wrap flakes into a box that follows the camera.
      const half = box / 2;
      x = ((((x - c.x + half) % box) + box) % box) + c.x - half;
      z = ((((z - c.z + half) % box) + box) % box) + c.z - half;
      if (y < c.y - 20) y += 50;
      if (y > c.y + 30) y -= 50;
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    }
    p.needsUpdate = true;
  };

  return {
    group,
    sun,
    sunDir: SUN_DIR,
    exposure: th.exposure,
    setStartLights: (n) => {
      startLamps.forEach((m, k) => {
        const on = n === 4 ? true : k < n && k < 3;
        const green = n === 4;
        m.color.set(on ? (green ? 0x1fdc5a : 0xff2a2a) : 0x220000);
        m.emissive.set(on ? (green ? 0x1fdc5a : 0xff2a2a) : 0x000000);
        m.emissiveIntensity = on ? 2 : 0;
      });
    },
    updateSnow,
    markCheckpoint: (k, passed) => {
      const m = arches[k + 1];
      if (!m) return;
      m.emissiveIntensity = passed ? 0.5 : 0.08;
    },
    dispose: () => {
      scene.remove(group);
      group.traverse((o) => {
        const inst = o as THREE.InstancedMesh;
        if (inst.isInstancedMesh) inst.dispose();
      });
      disposables.forEach((d) => d.dispose());
    },
  };
}
