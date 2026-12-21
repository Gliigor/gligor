/**
 * The one car: a small, chunky toy sports car with a frog at the wheel.
 * Its body texture comes from the PaintJob canvas.
 */
import * as THREE from "three";

export interface CarModel {
  group: THREE.Group;
  /** The painted body, for raycasting in the paint shop. */
  body: THREE.Mesh;
  texture: THREE.CanvasTexture;
  setAccent: (c: string) => void;
  setRims: (c: string) => void;
  /** Spin the wheels (metres travelled) and turn the front ones (-1..1). */
  animate: (distance: number, steer: number) => void;
  /** Turn the car into a see-through ghost, tinted towards `color`. */
  setGhost: (on: boolean, color?: string) => void;
  /** How solid a ghost looks right now (0..1). Only for cars in ghost mode. */
  setGhostOpacity: (opacity: number) => void;
  dispose: () => void;
}

const BLACK = new THREE.Color(0);
const L = 4.0;
const H = 0.9;
const W = 1.9;
export const WHEEL_R = 0.46;

/** The body: a box pushed and pulled into a wedge-nosed, round-shouldered shape. */
function bodyGeometry(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(L, H, W, 28, 8, 14);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const xn = x / (L / 2);
    const yn = (y + H / 2) / H;
    const front = Math.max(0, xn);
    const back = Math.max(0, -xn);
    // Low nose, slightly dipped tail.
    const top = 1 - 0.5 * Math.pow(front, 1.5) - 0.18 * back * back;
    const ny = -H / 2 + yn * H * top;
    // Rounded in plan and pulled in at the shoulders.
    const arch = Math.exp(-(((x - 1.3) / 0.5) ** 2)) + Math.exp(-(((x + 1.3) / 0.5) ** 2));
    const nz = z * (1 - 0.14 * xn ** 4) * (1 - 0.2 * yn ** 3) * (1 + 0.07 * arch * (1 - yn));
    // Round off the bumpers.
    const nx = x * (1 - 0.05 * (yn - 0.45) ** 2 * 4 * Math.abs(xn) ** 3);
    p.setXYZ(i, nx, ny + H / 2 + 0.24, nz);
  }
  const ng = g.toNonIndexed();
  g.dispose();
  ng.computeVertexNormals();
  projectUVs(ng);
  return ng;
}

/** Per triangle, use the side, other side or top of the paint canvas depending on which way it faces. */
function projectUVs(g: THREE.BufferGeometry) {
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const minY = 0.24;
  const maxY = 0.24 + H;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    n.subVectors(c, b).cross(b.clone().sub(a)).normalize();
    const side = Math.abs(n.z) > Math.abs(n.y) * 0.9 && Math.abs(n.z) > Math.abs(n.x) * 0.5;
    for (let k = 0; k < 3; k++) {
      const x = p.getX(i + k);
      const y = p.getY(i + k);
      const z = p.getZ(i + k);
      const xr = (x + L / 2) / L;
      let u: number;
      let v: number;
      // n points into the body here (the cross product is taken b→c × a→b), so n.z < 0 is the +z side.
      if (side && n.z < 0) {
        u = xr / 3;
        v = (y - minY) / (maxY - minY);
      } else if (side) {
        u = 1 / 3 + (1 - xr) / 3;
        v = (y - minY) / (maxY - minY);
      } else {
        u = 2 / 3 + xr / 3;
        v = (z + W / 2) / W;
      }
      uv[(i + k) * 2] = Math.min(0.999, Math.max(0.001, u));
      uv[(i + k) * 2 + 1] = Math.min(0.999, Math.max(0.001, v));
    }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

export function buildCar(canvas: HTMLCanvasElement): CarModel {
  const group = new THREE.Group();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const paint = new THREE.MeshPhysicalMaterial({ map: texture, roughness: 0.32, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12 });
  const body = new THREE.Mesh(bodyGeometry(), paint);
  body.castShadow = true;
  group.add(body);

  // An open-top roadster: a windscreen and a cockpit, so you can see the driver.
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fc8e8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.45, clearcoat: 1 });
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.46, 1.5), glass);
  screen.position.set(0.32, 1.34, 0);
  screen.rotation.z = 0.62;
  group.add(screen);
  const seat = new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.9 });
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.12, 1.35), seat);
  cockpit.position.set(-0.45, 1.12, 0);
  group.add(cockpit);

  // The driver.
  const frogSkin = new THREE.MeshStandardMaterial({ color: 0x5fae3a, roughness: 0.6 });
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const black = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), frogSkin);
  head.scale.set(1, 0.82, 1.1);
  head.position.set(-0.5, 1.42, 0);
  group.add(head);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), white);
    eye.position.set(-0.36, 1.62, s * 0.15);
    group.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), black);
    pupil.position.set(-0.26, 1.63, s * 0.15);
    group.add(pupil);
  }

  // Spoiler.
  const accent = new THREE.MeshPhysicalMaterial({ color: 0xf5d37a, roughness: 0.35, clearcoat: 1 });
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 1.8), accent);
  wing.position.set(-1.78, 1.42, 0);
  wing.rotation.z = 0.1;
  wing.castShadow = true;
  group.add(wing);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.32, 0.06), accent);
    post.position.set(-1.72, 1.24, s * 0.55);
    group.add(post);
  }

  // Lights.
  const head1 = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3c8, emissiveIntensity: 1.4 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff1a1a, emissiveIntensity: 1.2 });
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.34), head1);
    hl.position.set(1.9, 0.55, s * 0.6);
    hl.rotation.z = -0.35;
    group.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.4), tail);
    tl.position.set(-2.0, 0.85, s * 0.58);
    group.add(tl);
  }

  // Wheels: big and chunky.
  const tyre = new THREE.MeshStandardMaterial({ color: 0x1a1a1d, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.3, metalness: 0.4 });
  const tyreGeo = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.42, 22);
  tyreGeo.rotateX(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(WHEEL_R * 0.6, WHEEL_R * 0.6, 0.44, 5);
  rimGeo.rotateX(Math.PI / 2);
  const hubGeo = new THREE.BoxGeometry(WHEEL_R * 1.3, 0.1, 0.46);
  const wheels: { spin: THREE.Group; steer: THREE.Group; front: boolean }[] = [];
  for (const [x, front] of [
    [1.3, true],
    [-1.3, false],
  ] as const)
    for (const s of [-1, 1]) {
      const steer = new THREE.Group();
      steer.position.set(x, WHEEL_R, s * 0.98);
      const spin = new THREE.Group();
      const t = new THREE.Mesh(tyreGeo, tyre);
      t.castShadow = true;
      spin.add(t);
      spin.add(new THREE.Mesh(rimGeo, rimMat));
      spin.add(new THREE.Mesh(hubGeo, rimMat));
      steer.add(spin);
      group.add(steer);
      wheels.push({ spin, steer, front });
    }

  const allMaterials = [paint, glass, seat, frogSkin, white, black, accent, head1, tail, tyre, rimMat];
  return {
    group,
    body,
    texture,
    setAccent: (c) => accent.color.set(c),
    setRims: (c) => rimMat.color.set(c),
    animate: (dist, steer) => {
      for (const w of wheels) {
        w.spin.rotation.z = -dist / WHEEL_R;
        if (w.front) w.steer.rotation.y = -steer * 0.42;
      }
    },
    setGhost: (on, color) => {
      const glow = new THREE.Color(color ?? "#ffffff");
      for (const m of allMaterials) {
        if (m === head1 || m === tail) m.emissiveIntensity = on ? 0.15 : m === head1 ? 1.4 : 1.2;
        else {
          m.emissive.copy(on ? glow : BLACK);
          m.emissiveIntensity = on ? 0.12 : 1;
        }
        m.transparent = on || m === glass;
        m.opacity = on ? 0.25 : m === glass ? 0.45 : 1;
        m.depthWrite = !on;
      }
      group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = !on;
      });
    },
    setGhostOpacity: (opacity) => {
      for (const m of allMaterials) m.opacity = m === glass ? opacity * 0.6 : opacity;
    },
    dispose: () => {
      texture.dispose();
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
      for (const m of allMaterials) m.dispose();
    },
  };
}
