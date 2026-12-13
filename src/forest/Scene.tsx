import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Github, Mail } from "lucide-react";
import Fireflies from "./Fireflies";
import Scenery, { DEPTH, LayerName, geometry } from "./Scenery";
import { SECTIONS, SECTION_VIEWS, XIcon } from "./sections";

const WHEEL_PX_PER_SECTION = 650;
const SETTLE_MS = 170;
const MAX_STEP = 1.35;
const COMMIT = 0.12;
const MOMENTUM_GAP_MS = 110;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function useViewport() {
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const on = () => {
      clearTimeout(t);
      t = setTimeout(() => setVp({ w: window.innerWidth, h: window.innerHeight }), 120);
    };
    window.addEventListener("resize", on);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", on);
    };
  }, []);
  return vp;
}

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
};

/** Can `target` (or an ancestor up to the root) still scroll vertically in direction dy? */
function scrollsInside(target: EventTarget | null, root: HTMLElement, dy: number): boolean {
  let el = target as HTMLElement | null;
  while (el && el !== root) {
    if (el.dataset?.scroll !== undefined && el.scrollHeight > el.clientHeight + 1) {
      if (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
      if (dy < 0 && el.scrollTop > 0) return true;
    }
    el = el.parentElement;
  }
  return false;
}

/**
 * The landing: a fixed viewport where wheel, touch and keys move a camera
 * along a forest stream instead of scrolling the page.
 */
export default function Scene() {
  const vp = useViewport();
  const S = SECTIONS.length;
  const g = useMemo(() => geometry(vp.w, vp.h, S), [vp.w, vp.h, S]);
  const [params] = useSearchParams();
  const initial = Math.max(0, SECTIONS.findIndex((s) => s.id === params.get("s")));

  const root = useRef<HTMLDivElement>(null);
  const layers = useRef<Partial<Record<LayerName, HTMLDivElement | null>>>({});
  const content = useRef<HTMLDivElement>(null);
  const sectionEls = useRef<(HTMLElement | null)[]>([]);
  const trailFill = useRef<HTMLDivElement>(null);
  const cam = useRef({ p: initial, target: initial, raf: 0, last: 0 });
  const gesture = useRef({ active: false, rest: initial, timer: 0 as unknown as ReturnType<typeof setTimeout> });
  const geom = useRef(g);
  geom.current = g;
  const [active, setActive] = useState(initial);
  const activeRef = useRef(initial);
  const [moved, setMoved] = useState(initial !== 0);

  const layerRef = useCallback(
    (name: LayerName) => (el: HTMLDivElement | null) => {
      layers.current[name] = el;
    },
    [],
  );

  const apply = useCallback(() => {
    const { p } = cam.current;
    const { w } = geom.current;
    for (const [name, el] of Object.entries(layers.current)) {
      if (el) el.style.transform = `translate3d(${(-p * w * DEPTH[name as LayerName]).toFixed(1)}px,0,0)`;
    }
    if (content.current) content.current.style.transform = `translate3d(${(-p * w).toFixed(1)}px,0,0)`;
    sectionEls.current.forEach((el, i) => {
      if (!el) return;
      const r = clamp(1 - Math.abs(p - i) * 1.25, 0, 1);
      el.style.setProperty("--reveal", r.toFixed(3));
    });
    if (trailFill.current) trailFill.current.style.transform = `scaleX(${(p / (S - 1)).toFixed(4)})`;
    const idx = Math.round(p);
    if (idx !== activeRef.current) {
      activeRef.current = idx;
      setActive(idx);
    }
  }, [S]);

  const step = useCallback(
    (t: number) => {
      const c = cam.current;
      const dt = c.last ? Math.min(64, t - c.last) : 16;
      c.last = t;
      c.p += (c.target - c.p) * (1 - Math.exp(-dt / 150));
      if (Math.abs(c.target - c.p) < 0.0004) c.p = c.target;
      apply();
      if (c.p !== c.target) c.raf = requestAnimationFrame(step);
      else {
        c.raf = 0;
        c.last = 0;
      }
    },
    [apply],
  );

  const kick = useCallback(() => {
    if (!cam.current.raf) cam.current.raf = requestAnimationFrame(step);
  }, [step]);

  const goTo = useCallback(
    (i: number) => {
      const to = clamp(Math.round(i), 0, S - 1);
      cam.current.target = to;
      gesture.current.rest = to;
      if (to !== 0) setMoved(true);
      kick();
    },
    [S, kick],
  );

  // Re-apply after a resize (layer widths changed).
  useEffect(() => apply(), [g, apply]);

  // Lock page scroll while the forest is open.
  useEffect(() => {
    document.documentElement.classList.add("fx-lock");
    return () => document.documentElement.classList.remove("fx-lock");
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const gs = gesture.current;

    const settle = () => {
      const c = cam.current;
      const delta = c.target - gs.rest;
      const to = delta > 0.08 ? gs.rest + 1 : delta < -0.08 ? gs.rest - 1 : gs.rest;
      gs.active = false;
      goTo(to);
    };

    const nudge = (amount: number) => {
      const c = cam.current;
      if (!gs.active) {
        gs.active = true;
        gs.rest = Math.round(c.target);
      }
      c.target = clamp(c.target + amount, Math.max(0, gs.rest - MAX_STEP), Math.min(S - 1, gs.rest + MAX_STEP));
      setMoved(true);
      kick();
    };

    let wheelLocked = false;
    let wheelLast = { t: 0, abs: 0, sign: 0 };
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // pinch-zoom
      const dy = e.deltaY;
      if (scrollsInside(e.target, el, dy)) return;
      e.preventDefault();
      let d = Math.abs(e.deltaX) > Math.abs(dy) ? e.deltaX : dy;
      if (e.deltaMode === 1) d *= 16;
      else if (e.deltaMode === 2) d *= window.innerHeight;
      const now = performance.now();
      const abs = Math.abs(d);
      const gap = now - wheelLast.t;
      const rising = abs > wheelLast.abs * 1.6 + 4;
      const sign = Math.sign(d);
      const reversed = sign !== 0 && wheelLast.sign !== 0 && sign !== wheelLast.sign;
      wheelLast = { t: now, abs, sign };
      if (wheelLocked) {
        if (gap > MOMENTUM_GAP_MS || reversed || (rising && gap > 40)) wheelLocked = false;
        else return;
      }
      nudge(d / WHEEL_PX_PER_SECTION);
      clearTimeout(gs.timer);
      const off = cam.current.target - gs.rest;
      if (Math.abs(off) >= COMMIT) {
        wheelLocked = true;
        settle();
      } else gs.timer = setTimeout(settle, SETTLE_MS);
    };

    // Touch: drag moves the camera with the finger; a flick or a long drag goes to the next section.
    let touch: { x: number; y: number; t: number; p: number; axis: "x" | "y" | null; native: boolean } | null = null;
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t0 = e.touches[0];
      touch = { x: t0.clientX, y: t0.clientY, t: performance.now(), p: Math.round(cam.current.target), axis: null, native: false };
      gs.rest = touch.p;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!touch || e.touches.length !== 1) return;
      const t1 = e.touches[0];
      const dx = touch.x - t1.clientX;
      const dy = touch.y - t1.clientY;
      if (!touch.axis && Math.hypot(dx, dy) > 8) {
        touch.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        touch.native = touch.axis === "y" && scrollsInside(e.target, el, dy);
      }
      if (!touch.axis || touch.native) return;
      e.preventDefault();
      const d = touch.axis === "x" ? dx : dy;
      const span = touch.axis === "x" ? window.innerWidth : window.innerHeight;
      cam.current.target = clamp(touch.p + (d / span) * 1.1, Math.max(0, touch.p - 1), Math.min(S - 1, touch.p + 1));
      setMoved(true);
      kick();
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (!touch || touch.native || !touch.axis) {
        touch = null;
        return;
      }
      const t1 = e.changedTouches[0];
      const d = touch.axis === "x" ? touch.x - t1.clientX : touch.y - t1.clientY;
      const v = d / Math.max(1, performance.now() - touch.t);
      const dir = Math.abs(d) > 60 || Math.abs(v) > 0.4 ? Math.sign(d) : 0;
      goTo(touch.p + dir);
      touch = null;
    };

    // Tabbing into a section travels there; the browser must never scroll the clipped containers itself.
    const onFocusIn = (e: FocusEvent) => {
      const sec = (e.target as HTMLElement).closest<HTMLElement>("[data-section]");
      el.scrollLeft = 0;
      el.scrollTop = 0;
      if (sec) {
        const i = Number(sec.dataset.section);
        if (Math.round(cam.current.target) !== i) goTo(i);
      }
    };
    const onScroll = () => {
      el.scrollLeft = 0;
      el.scrollTop = 0;
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);
    el.addEventListener("focusin", onFocusIn);
    el.addEventListener("scroll", onScroll, true);
    return () => {
      clearTimeout(gs.timer);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      el.removeEventListener("focusin", onFocusIn);
      el.removeEventListener("scroll", onScroll, true);
    };
  }, [S, goTo, kick]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      const onControl = (e.target as HTMLElement)?.closest?.("button, a, summary");
      const cur = Math.round(cam.current.target);
      let to: number | null = null;
      if (["ArrowDown", "ArrowRight", "PageDown"].includes(e.key) || (e.key === " " && !e.shiftKey && !onControl)) to = cur + 1;
      else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key) || (e.key === " " && e.shiftKey && !onControl)) to = cur - 1;
      else if (e.key === "Home") to = 0;
      else if (e.key === "End") to = S - 1;
      if (to === null) return;
      e.preventDefault();
      goTo(to);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [S, goTo]);

  useEffect(() => {
    const c = cam.current;
    return () => cancelAnimationFrame(c.raf);
  }, []);

  const getCamera = useCallback(() => cam.current.p * geom.current.w, []);

  return (
    <div ref={root} className="gx fx-root">
      <Scenery g={g} layerRef={layerRef} />
      <Fireflies getCamera={getCamera} />

      <div ref={content} className="fx-content" style={{ width: g.w * S }}>
        {SECTIONS.map((s, i) => {
          const View = SECTION_VIEWS[s.id];
          return (
            <section
              key={s.id}
              ref={(el) => (sectionEls.current[i] = el)}
              data-section={i}
              aria-label={s.label}
              className={`fx-section fx-section-${s.id}`}
              style={{ left: i * g.w, width: g.w }}
            >
              <div className="fx-section-scroll" data-scroll>
                <View onExplore={() => goTo(1)} />
              </div>
            </section>
          );
        })}
      </div>

      <header className="fx-header">
        <button type="button" className="fx-logo" onClick={() => goTo(0)} aria-label="gligor.xyz, back to the start">
          gligor<span className="text-gx-accent">.</span>xyz
        </button>
        <nav className="fx-nav" aria-label="Sections">
          {SECTIONS.slice(1).map((s, k) => (
            <button
              key={s.id}
              type="button"
              onClick={() => goTo(k + 1)}
              aria-current={active === k + 1 ? "true" : undefined}
              className="fx-nav-link"
            >
              {s.label}
            </button>
          ))}
        </nav>
        <div className="fx-social">
          <a href="https://github.com" target="_blank" rel="noopener noreferrer" aria-label="GitHub">
            <Github size={18} aria-hidden />
          </a>
          <a href="https://x.com" target="_blank" rel="noopener noreferrer" aria-label="X">
            <XIcon size={16} />
          </a>
          <a href="mailto:gligor@jancev.com" aria-label="Email">
            <Mail size={18} aria-hidden />
          </a>
        </div>
      </header>

      <nav className="fx-trail" aria-label="Forest path">
        <button type="button" className="fx-trail-arrow" onClick={() => goTo(active - 1)} disabled={active === 0} aria-label="Previous">
          <ChevronLeft size={18} aria-hidden />
        </button>
        <div className="fx-trail-track">
          <div className="fx-trail-line">
            <div ref={trailFill} className="fx-trail-fill" />
          </div>
          {SECTIONS.map((s, i) => (
            <button
              key={s.id}
              type="button"
              className="fx-trail-stop"
              style={{ left: `${(i / (S - 1)) * 100}%` }}
              onClick={() => goTo(i)}
              aria-current={active === i ? "step" : undefined}
              aria-label={s.label}
            >
              <span className="fx-trail-dot" />
              <span className="fx-trail-label">{s.label}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="fx-trail-arrow"
          onClick={() => goTo(active + 1)}
          disabled={active === S - 1}
          aria-label="Next"
        >
          <ChevronRight size={18} aria-hidden />
        </button>
      </nav>

      <p className={`fx-hint ${moved ? "fx-hint-gone" : ""}`} aria-hidden={moved}>
        <span className="fx-hint-mouse" aria-hidden />
        Scroll, swipe or use the arrow keys to wander
      </p>
    </div>
  );
}
