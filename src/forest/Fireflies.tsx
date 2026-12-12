import { useEffect, useRef } from "react";
import { createRng } from "@/gauntlet/rng";

interface Fly {
  x: number;
  y: number;
  a: number;
  speed: number;
  phase: number;
  rate: number;
  size: number;
  warm: boolean;
}

/**
 * Glowing motes drifting between the trees. One canvas, a pre-rendered glow
 * sprite, capped pixel ratio, and it sleeps while the tab is hidden.
 * `getCamera` returns the camera's x offset in px, for parallax.
 */
export default function Fireflies({
  getCamera,
  depth = 0.7,
  still = false,
}: {
  getCamera: () => number;
  depth?: number;
  still?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cam = useRef(getCamera);
  cam.current = getCamera;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    let w = 0;
    let h = 0;
    let flies: Fly[] = [];
    let raf = 0;
    const pad = 60;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const sprite = (color: string) => {
      const s = document.createElement("canvas");
      s.width = s.height = 64;
      const g = s.getContext("2d")!;
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, "rgba(255,255,240,1)");
      grad.addColorStop(0.12, color);
      grad.addColorStop(0.4, color.replace(/[\d.]+\)$/, "0.18)"));
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      return s;
    };
    const gold = sprite("rgba(245,211,122,0.9)");
    const teal = sprite("rgba(120,230,220,0.85)");

    const setup = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const rng = createRng(`flies:${w}`);
      const count = w < 640 ? 22 : w < 1200 ? 36 : 48;
      flies = Array.from({ length: count }, () => ({
        x: rng.next() * (w + pad * 2),
        y: h * (0.22 + rng.next() * 0.68),
        a: rng.next() * Math.PI * 2,
        speed: 0.08 + rng.next() * 0.22,
        phase: rng.next() * Math.PI * 2,
        rate: 0.6 + rng.next() * 1.4,
        size: 10 + rng.next() * 16,
        warm: rng.chance(0.72),
      }));
    };

    let last = 0;
    const frame = (t: number) => {
      const dt = last ? Math.min(50, t - last) : 16;
      last = t;
      const span = w + pad * 2;
      const off = cam.current() * depth;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (const f of flies) {
        if (!still) {
          f.a += (Math.sin(t / 2400 + f.phase) * 0.5) * 0.02;
          f.x += Math.cos(f.a) * f.speed * dt * 0.06;
          f.y += Math.sin(f.a) * f.speed * dt * 0.04;
          if (f.y < h * 0.15) f.a = Math.abs(f.a);
          if (f.y > h * 0.95) f.a = -Math.abs(f.a);
        }
        const glow = still ? 0.7 : 0.25 + 0.75 * Math.max(0, Math.sin(t / 1000 * f.rate + f.phase));
        const sx = ((((f.x - off) % span) + span) % span) - pad;
        ctx.globalAlpha = glow;
        ctx.drawImage(f.warm ? gold : teal, sx - f.size / 2, f.y - f.size / 2, f.size, f.size);
      }
      ctx.globalAlpha = 1;
      if (!still) raf = requestAnimationFrame(frame);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      last = 0;
      raf = requestAnimationFrame(frame);
    };
    const onVisibility = () => (document.hidden ? cancelAnimationFrame(raf) : start());
    let resizeTimer: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        setup();
        start();
      }, 150);
    };

    setup();
    start();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", onResize);
    // In still mode, redraw when the camera moves.
    const stillTimer = still ? setInterval(start, 400) : undefined;
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(resizeTimer);
      clearInterval(stillTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
    };
  }, [depth, still]);

  return <canvas ref={canvas} className="fx-fireflies" aria-hidden />;
}
