/**
 * The paint shop: the car on a snowy turntable. Drag the background to spin
 * it, drag on the car to paint.
 */
import * as THREE from "three";
import { buildCar, CarModel } from "./carModel";
import { PaintJob } from "./paint";

export class Garage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  private model: CarModel;
  private raf = 0;
  private alive = true;
  private ro: ResizeObserver;
  private yaw = -0.6;
  private pitch = 0.32;
  private spin = 0.25;
  private drag: { mode: "rotate" | "paint"; x: number; y: number; last?: { u: number; v: number } } | null = null;
  private ray = new THREE.Raycaster();
  brushColor = "#ffffff";
  brushSize = 14;
  painting = true;

  constructor(
    private host: HTMLElement,
    private paint: PaintJob,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const el = this.renderer.domElement;
    el.style.display = "block";
    el.style.width = "100%";
    el.style.height = "100%";
    el.style.touchAction = "none";
    host.appendChild(el);

    this.scene.background = new THREE.Color("#dfe9f7");
    this.scene.fog = new THREE.Fog("#dfe9f7", 18, 40);
    this.scene.add(new THREE.HemisphereLight(0xdfe9ff, 0xffffff, 1.3));
    const key = new THREE.DirectionalLight(0xfff1dc, 2.4);
    key.position.set(-5, 9, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = key.shadow.camera.bottom = -5;
    key.shadow.camera.right = key.shadow.camera.top = 5;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xbcd4ff, 1.0);
    rim.position.set(6, 4, -6);
    this.scene.add(rim);
    // Snowy floor and a turntable.
    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({ color: 0xf5f8ff, roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    const table = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.5, 0.12, 48), new THREE.MeshStandardMaterial({ color: 0x2b3a55, roughness: 0.5 }));
    table.position.y = 0.06;
    table.receiveShadow = true;
    this.scene.add(table);

    this.model = buildCar(paint.canvas);
    this.model.group.position.y = 0.12;
    this.model.group.position.x = 0;
    this.model.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true;
    });
    this.scene.add(this.model.group);
    this.setLivery(paint.livery.accent, paint.livery.rims);
    paint.onChange = () => {
      this.model.texture.needsUpdate = true;
    };

    el.addEventListener("pointerdown", this.down);
    window.addEventListener("pointermove", this.move);
    window.addEventListener("pointerup", this.up);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  setLivery(accent: string, rims: string) {
    this.model.setAccent(accent);
    this.model.setRims(rims);
  }

  private hit(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const p = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(p, this.camera);
    const h = this.ray.intersectObject(this.model.body, false)[0];
    return h?.uv ? { u: h.uv.x, v: h.uv.y } : null;
  }

  private down = (e: PointerEvent) => {
    const h = this.painting ? this.hit(e) : null;
    if (h) {
      this.paint.snapshot();
      this.paint.dab(h.u, h.v, this.brushColor, this.brushSize);
      this.drag = { mode: "paint", x: e.clientX, y: e.clientY, last: h };
    } else this.drag = { mode: "rotate", x: e.clientX, y: e.clientY };
    this.spin = 0;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  private move = (e: PointerEvent) => {
    if (!this.drag) {
      const h = this.painting ? this.hit(e) : null;
      this.renderer.domElement.style.cursor = h ? "crosshair" : "grab";
      return;
    }
    if (this.drag.mode === "rotate") {
      this.yaw -= (e.clientX - this.drag.x) * 0.008;
      this.pitch = Math.min(1.2, Math.max(0.05, this.pitch + (e.clientY - this.drag.y) * 0.005));
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    } else {
      const h = this.hit(e);
      if (h) {
        this.paint.dab(h.u, h.v, this.brushColor, this.brushSize, this.drag.last);
        this.drag.last = h;
      } else this.drag.last = undefined;
    }
  };

  private up = () => {
    if (this.drag?.mode === "paint") this.paint.save();
    this.drag = null;
  };

  private resize() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private frame = () => {
    if (!this.alive) return;
    this.raf = requestAnimationFrame(this.frame);
    this.yaw += this.spin * 0.01;
    const d = this.camera.aspect < 0.9 ? 15 : 11.5;
    this.camera.position.set(Math.cos(this.yaw) * Math.cos(this.pitch) * d, 0.9 + Math.sin(this.pitch) * d, Math.sin(this.yaw) * Math.cos(this.pitch) * d);
    this.camera.lookAt(0, 0.85, 0);
    this.model.animate(0, 0);
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.alive = false;
    cancelAnimationFrame(this.raf);
    this.renderer.domElement.removeEventListener("pointerdown", this.down);
    window.removeEventListener("pointermove", this.move);
    window.removeEventListener("pointerup", this.up);
    this.ro.disconnect();
    this.paint.onChange = () => {};
    this.model.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose?.();
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
