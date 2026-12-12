import { memo, useMemo } from "react";
import { createRng } from "@/gauntlet/rng";
import { forestPath, groundPath, treeAt } from "./trees";

/** How fast each layer moves relative to the camera (1 = with the content). */
export const DEPTH = {
  moon: 0.04,
  hills: 0.12,
  far: 0.28,
  mid: 0.55,
  water: 0.8,
  bank: 1,
  fore: 1.3,
} as const;
export type LayerName = keyof typeof DEPTH;

export interface Geometry {
  w: number;
  h: number;
  sections: number;
  horizon: number;
  mobile: boolean;
}

export function geometry(w: number, h: number, sections: number): Geometry {
  const mobile = w < 640;
  return { w, h, sections, mobile, horizon: Math.round(h * (mobile ? 0.72 : 0.68)) };
}

export const layerWidth = (g: Geometry, d: number) => Math.ceil(g.w + (g.sections - 1) * g.w * d + 40);

/** Layer x for something that should sit at `screenX` when the camera rests on `section`. */
const at = (g: Geometry, d: number, section: number, screenX: number) => screenX + section * g.w * d;

function Stars({ g }: { g: Geometry }) {
  const stars = useMemo(() => {
    const rng = createRng("stars");
    const n = g.mobile ? 50 : 110;
    return Array.from({ length: n }, () => ({
      x: rng.next() * g.w,
      y: rng.next() * g.horizon * 0.62,
      r: 0.4 + rng.next() * 1.1,
      tw: rng.chance(0.25),
      d: rng.next() * 6,
    }));
  }, [g.w, g.horizon, g.mobile]);
  return (
    <svg className="absolute inset-0" width={g.w} height={g.h} aria-hidden>
      {stars.map((s, i) => (
        <circle
          key={i}
          cx={s.x}
          cy={s.y}
          r={s.r}
          fill="#e9f6ef"
          opacity={0.35 + s.r * 0.3}
          className={s.tw ? "fx-twinkle" : undefined}
          style={s.tw ? { animationDelay: `${s.d}s` } : undefined}
        />
      ))}
    </svg>
  );
}

type Refs = (name: LayerName) => (el: HTMLDivElement | null) => void;

function Scenery({ g, layerRef }: { g: Geometry; layerRef: Refs }) {
  const { w, h, horizon, sections, mobile } = g;
  const p = useMemo(() => {
    const mid = DEPTH.mid;
    const moonX = mobile ? w * 0.72 : w * 0.74;
    const foreTrees: string[] = [];
    const rng = createRng("fore");
    for (let i = 0; i < sections; i++) {
      for (const side of [-1, 1]) {
        const x = at(g, DEPTH.fore, i, side < 0 ? -w * (mobile ? 0.1 : 0.03) : w * (mobile ? 1.1 : 1.03));
        foreTrees.push(treeAt(x, h + 20, h * (1.0 + rng.next() * 0.25), `fore-${i}-${side}`));
      }
    }
    return {
      moonX,
      hills: groundPath(layerWidth(g, DEPTH.hills), horizon - h * 0.16, h * 0.05, horizon + 4, "hills", Math.max(140, w * 0.16)),
      far: forestPath({
        width: layerWidth(g, DEPTH.far),
        base: horizon - 4,
        minH: h * 0.1,
        maxH: h * 0.24,
        spacing: Math.max(16, h * 0.028),
        seed: "far",
      }),
      mid: forestPath({
        width: layerWidth(g, mid),
        base: horizon + 2,
        minH: h * 0.24,
        maxH: h * 0.44,
        spacing: Math.max(46, h * 0.085),
        broadleaf: 0.12,
        seed: "mid",
        clearings: [
          { x: at(g, mid, 0, w * 0.5), half: w * (mobile ? 0.28 : 0.16) },
          { x: at(g, mid, 0, moonX), half: w * 0.08 },
          { x: at(g, mid, 1, w * (mobile ? 0.5 : 0.84)), half: w * 0.07 }, // waterfall by Pepetle
        ],
      }),
      midBank: groundPath(layerWidth(g, mid), horizon + 1, 2.5, horizon + 9, "midbank", 90),
      bank: groundPath(layerWidth(g, DEPTH.bank), h * 0.94, h * 0.012, h + 4, "bank", 110),
      fore: foreTrees.join(""),
      fallX: at(g, mid, 1, w * (mobile ? 0.5 : 0.84)),
      glints: (() => {
        const r = createRng("glints");
        const lw = layerWidth(g, DEPTH.water);
        return Array.from({ length: Math.round(lw / 34) }, () => ({
          x: r.next() * lw,
          y: horizon + 6 + Math.pow(r.next(), 1.6) * (h - horizon - 10),
          len: 8 + r.next() * 40,
          grp: r.int(3),
        }));
      })(),
      shrooms: (() => {
        const r = createRng("shrooms");
        const out: { x: number; y: number; s: number; teal: boolean }[] = [];
        for (let i = 0; i < sections; i++) {
          for (let k = 0; k < 3; k++) {
            if (mobile && k === 2) continue;
            const base = at(g, DEPTH.bank, i, w * (k === 0 ? 0.06 + r.next() * 0.1 : k === 1 ? 0.84 + r.next() * 0.1 : 0.2 + r.next() * 0.08));
            out.push({ x: base, y: h * 0.945, s: 0.7 + r.next() * 0.6, teal: r.chance(0.5) });
          }
        }
        return out;
      })(),
    };
  }, [g, w, h, horizon, sections, mobile]);

  const layer = (name: LayerName, children: React.ReactNode, className = "") => (
    <div ref={layerRef(name)} className={`fx-layer ${className}`} style={{ width: layerWidth(g, DEPTH[name]) }} aria-hidden>
      {children}
    </div>
  );

  const waterTop = horizon;
  return (
    <>
      {/* Sky, stars and the still water surface. */}
      <div className="fx-sky" aria-hidden>
        <Stars g={g} />
        <div className="fx-water" style={{ top: waterTop }} />
      </div>

      {layer(
        "moon",
        <>
          <div className="fx-moon-halo" style={{ left: p.moonX, top: h * 0.15 }} />
          <div className="fx-moon" style={{ left: p.moonX, top: h * 0.15 }} />
          <div className="fx-moon-path" style={{ left: p.moonX, top: waterTop + 4, height: h - waterTop }} />
        </>,
      )}

      {layer(
        "hills",
        <svg width={layerWidth(g, DEPTH.hills)} height={h}>
          <path d={p.hills} fill="#12303a" />
        </svg>,
      )}

      {layer(
        "far",
        <>
          <svg width={layerWidth(g, DEPTH.far)} height={h}>
            <defs>
              <linearGradient id="fx-refl-fade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
                <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
              <mask id="fx-refl-mask" maskUnits="userSpaceOnUse">
                <rect x="0" y={horizon} width="100%" height={h - horizon} fill="url(#fx-refl-fade)" />
              </mask>
            </defs>
            <path d={p.far} fill="#153a3d" />
            <g mask="url(#fx-refl-mask)" opacity="0.5">
              <path d={p.far} fill="#0f2c30" transform={`translate(0 ${horizon * 2}) scale(1 -1)`} />
            </g>
          </svg>
          <div className="fx-mist fx-mist-a" style={{ top: horizon - h * 0.08, height: h * 0.14 }} />
        </>,
      )}

      {layer(
        "mid",
        <>
          <svg width={layerWidth(g, DEPTH.mid)} height={h}>
            <path d={p.mid} fill="#0c2522" />
            <g mask="url(#fx-refl-mask)" opacity="0.6">
              <path d={p.mid} fill="#081b19" transform={`translate(0 ${horizon * 2}) scale(1 -1)`} />
            </g>
            <path d={p.midBank} fill="#0a201d" />
          </svg>
          <div className="fx-fall" style={{ left: p.fallX, top: horizon - h * 0.34, height: h * 0.34 + 4 }}>
            <svg className="fx-fall-cliff" viewBox="0 0 100 100" preserveAspectRatio="none">
              <path d="M0,100 L3,70 L9,58 L12,44 L19,36 L24,22 L31,15 L37,6 L42,2 L58,2 L63,7 L67,12 L74,17 L79,30 L86,38 L90,52 L95,64 L100,100 Z" fill="#0a1e1b" />
              <path d="M42,2 L58,2 L63,7 L60,8 L55,5 L45,5 L40,8 L37,6 Z" fill="#1d4440" />
            </svg>
            <div className="fx-fall-water">
              <div className="fx-fall-stream" />
            </div>
            <div className="fx-fall-pool" />
            <div className="fx-fall-spray" />
          </div>
          <div className="fx-mist fx-mist-b" style={{ top: horizon - h * 0.05, height: h * 0.12 }} />
        </>,
      )}

      {layer(
        "water",
        <svg width={layerWidth(g, DEPTH.water)} height={h}>
          {[0, 1, 2].map((grp) => (
            <g key={grp} className={`fx-ripple fx-ripple-${grp}`}>
              {p.glints
                .filter((l) => l.grp === grp)
                .map((l, i) => (
                  <line
                    key={i}
                    x1={l.x}
                    x2={l.x + l.len}
                    y1={l.y}
                    y2={l.y}
                    stroke={grp === 1 ? "#f5d37a" : "#9be8df"}
                    strokeOpacity={0.12 + ((l.y - horizon) / (h - horizon)) * 0.25}
                    strokeWidth={1 + ((l.y - horizon) / (h - horizon)) * 1.4}
                    strokeLinecap="round"
                  />
                ))}
            </g>
          ))}
        </svg>,
      )}

      {layer(
        "bank",
        <>
          <svg width={layerWidth(g, DEPTH.bank)} height={h}>
            <path d={p.bank} fill="#06120f" />
          </svg>
          {p.shrooms.map((s, i) => (
            <div
              key={i}
              className={`fx-shroom ${s.teal ? "fx-shroom-teal" : ""}`}
              style={{ left: s.x, top: s.y, transform: `translate(-50%, -100%) scale(${s.s})`, animationDelay: `${(i % 5) * 0.7}s` }}
            />
          ))}
        </>,
      )}

      {layer(
        "fore",
        <svg width={layerWidth(g, DEPTH.fore)} height={h}>
          <path d={p.fore} fill="#030a08" />
        </svg>,
        "fx-fore",
      )}
    </>
  );
}

export default memo(Scenery);
