import { memo, useMemo } from "react";
import { forestPath, groundPath } from "./trees";

const W = 1600;
const H = 900;
const WATER = 640;

/**
 * A still picture of the forest by the stream. Used behind the Gauntlet
 * ("calm": dimmed and softly blurred) and as the reduced-motion landing
 * background ("full").
 */
function ForestBackdrop({ variant = "calm" }: { variant?: "calm" | "full" }) {
  const paths = useMemo(
    () => ({
      far: forestPath({ width: W, base: WATER - 40, minH: 120, maxH: 240, spacing: 34, seed: "bd-far" }),
      mid: forestPath({ width: W, base: WATER, minH: 220, maxH: 420, spacing: 70, broadleaf: 0.2, seed: "bd-mid" }),
      bank: groundPath(W, WATER - 4, 6, WATER + 14, "bd-bank"),
      near: forestPath({ width: W, base: H + 10, minH: 380, maxH: 620, spacing: 260, seed: "bd-near", clearings: [{ x: W / 2, half: 520 }] }),
    }),
    [],
  );
  const calm = variant === "calm";
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-0 overflow-hidden">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMax slice"
        className="h-full w-full"
        style={calm ? { filter: "blur(3px) saturate(0.85)", transform: "scale(1.03)" } : undefined}
      >
        <defs>
          <linearGradient id="bd-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#040b12" />
            <stop offset="0.55" stopColor="#0b2229" />
            <stop offset="0.72" stopColor="#174047" />
          </linearGradient>
          <radialGradient id="bd-moon" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#fff6d8" stopOpacity="0.9" />
            <stop offset="0.12" stopColor="#fff2c8" stopOpacity="0.55" />
            <stop offset="1" stopColor="#9be3dc" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="bd-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1d5155" />
            <stop offset="0.4" stopColor="#0f3236" />
            <stop offset="1" stopColor="#061514" />
          </linearGradient>
          <linearGradient id="bd-refl" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.5" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id="bd-refl-mask">
            <rect x="0" y={WATER} width={W} height={H - WATER} fill="url(#bd-refl)" />
          </mask>
        </defs>
        <rect width={W} height={H} fill="url(#bd-sky)" />
        <circle cx={W * 0.74} cy={170} r={260} fill="url(#bd-moon)" />
        <circle cx={W * 0.74} cy={170} r={34} fill="#fff4d6" opacity="0.9" />
        <path d={paths.far} fill="#16393c" />
        <path d={paths.mid} fill="#0c2421" />
        <rect x="0" y={WATER} width={W} height={H - WATER} fill="url(#bd-water)" />
        <g mask="url(#bd-refl-mask)" opacity="0.35">
          <path d={paths.mid} fill="#0a1c1a" transform={`translate(0 ${WATER * 2}) scale(1 -1)`} />
        </g>
        <ellipse cx={W * 0.74} cy={WATER + 60} rx={150} ry={5} fill="#fff4d6" opacity="0.25" />
        <ellipse cx={W * 0.72} cy={WATER + 110} rx={90} ry={3} fill="#fff4d6" opacity="0.18" />
        <path d={paths.bank} fill="#0a1d1a" />
        <path d={paths.near} fill="#040d0b" />
      </svg>
      <div
        className="absolute inset-0"
        style={{
          background: calm
            ? "radial-gradient(ellipse at 50% 40%, rgb(6 18 16 / 0.55), rgb(6 18 16 / 0.86) 70%)"
            : "linear-gradient(180deg, rgb(6 18 16 / 0.1), rgb(6 18 16 / 0.55))",
        }}
      />
    </div>
  );
}

export default memo(ForestBackdrop);
