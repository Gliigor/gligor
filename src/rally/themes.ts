/**
 * Scenery themes: each day from 19 Dec 2026 gets its own look (light, sky,
 * weather, forest). Purely visual, so it never touches the race itself.
 * Days before that keep the original look ("classic").
 */
import { hashSeed, rng } from "./sim/dmath";
import { layoutFor } from "./sim/track";

export interface Theme {
  id: string;
  name: string;
  emoji: string;
  horizon: string;
  zenith: string;
  /** Colour of the glow around the sun (or moon) in the sky. */
  glow: [number, number, number];
  sunDir: [number, number, number];
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  fogNear: number;
  fogFar: number;
  /** Thick, exponential fog instead (blizzard). */
  fogDensity?: number;
  exposure: number;
  pine: string;
  pineDark: string;
  /** Tree count multiplier, and how close to the road they may grow. */
  trees: number;
  treeGap: number;
  rocks: number;
  /** Distant mountains: how far beyond the track and how tall. */
  mountainGap: number;
  mountainHeight: [number, number];
  mountainBase: string;
  /** Hide the mountains (a blizzard swallows them). */
  mountains: boolean;
  flakes: number;
  flakeFall: number;
  flakeSize: number;
  /** Sideways wind on the flakes. */
  wind: number;
  stars: number;
  aurora: number;
  /** Little cabins with lit windows along the road. */
  cabins: number;
}

const CLASSIC: Theme = {
  id: "classic",
  name: "Morning glow",
  emoji: "🌄",
  horizon: "#f3d9cf",
  zenith: "#4f86d0",
  glow: [1.0, 0.78, 0.55],
  sunDir: [-0.55, 0.32, 0.78],
  sunColor: 0xffe0c4,
  sunIntensity: 2.6,
  hemiSky: 0xcfe0ff,
  hemiGround: 0xf6f1ff,
  hemiIntensity: 1.15,
  fogNear: 260,
  fogFar: 2400,
  exposure: 1.05,
  pine: "#24543a",
  pineDark: "#173826",
  trees: 1,
  treeGap: 8,
  rocks: 1,
  mountainGap: 1100,
  mountainHeight: [380, 1000],
  mountainBase: "#8fa3c2",
  mountains: true,
  flakes: 1,
  flakeFall: 1,
  flakeSize: 0.2,
  wind: 0,
  stars: 0,
  aurora: 0,
  cabins: 0,
};

export const THEMES: Theme[] = [
  CLASSIC,
  {
    ...CLASSIC,
    id: "bluebird",
    name: "Bluebird day",
    emoji: "☀️",
    horizon: "#d4e8ff",
    zenith: "#3d7fe0",
    glow: [1.0, 0.95, 0.85],
    sunDir: [0.35, 0.62, 0.7],
    sunColor: 0xfff7ea,
    sunIntensity: 2.9,
    hemiSky: 0xd8e8ff,
    fogNear: 320,
    fogFar: 2800,
    exposure: 1.0,
    flakes: 0.15,
    flakeFall: 0.7,
  },
  {
    ...CLASSIC,
    id: "golden",
    name: "Golden hour",
    emoji: "🌅",
    horizon: "#ffb27a",
    zenith: "#5560a8",
    glow: [1.0, 0.62, 0.3],
    sunDir: [-0.72, 0.13, 0.68],
    sunColor: 0xffbf7a,
    sunIntensity: 2.7,
    hemiSky: 0xdcdcf2,
    hemiGround: 0xf6e0ea,
    hemiIntensity: 1.05,
    fogNear: 220,
    fogFar: 2200,
    exposure: 1.05,
    flakes: 0.35,
    cabins: 7,
  },
  {
    ...CLASSIC,
    id: "blizzard",
    name: "Blizzard",
    emoji: "🌨️",
    horizon: "#c8d1db",
    zenith: "#99a6b6",
    glow: [0.5, 0.5, 0.5],
    sunDir: [0.1, 0.8, 0.5],
    sunColor: 0xeef3ff,
    sunIntensity: 0.9,
    hemiSky: 0xe6edf7,
    hemiGround: 0xf3f5fa,
    hemiIntensity: 1.7,
    fogNear: 25,
    fogFar: 420,
    fogDensity: 0.0085,
    exposure: 1.05,
    mountains: false,
    flakes: 3,
    flakeFall: 2.4,
    flakeSize: 0.26,
    wind: 8,
  },
  {
    ...CLASSIC,
    id: "aurora",
    name: "Aurora night",
    emoji: "🌌",
    horizon: "#1d2d52",
    zenith: "#04081a",
    glow: [0.55, 0.65, 0.9],
    sunDir: [0.45, 0.42, -0.6],
    sunColor: 0xb3ccff,
    sunIntensity: 1.3,
    hemiSky: 0x7f9fe0,
    hemiGround: 0x34405e,
    hemiIntensity: 0.8,
    fogNear: 180,
    fogFar: 1800,
    exposure: 1.2,
    mountainHeight: [260, 620],
    pine: "#1d4433",
    pineDark: "#102a1f",
    flakes: 0.3,
    flakeFall: 0.6,
    stars: 1,
    aurora: 1,
    cabins: 10,
  },
  {
    ...CLASSIC,
    id: "frost",
    name: "Frosted forest",
    emoji: "🌲",
    horizon: "#eef3fa",
    zenith: "#8fb3dd",
    glow: [1.0, 0.9, 0.8],
    sunDir: [-0.3, 0.45, 0.84],
    sunColor: 0xfff0e0,
    sunIntensity: 1.9,
    hemiIntensity: 1.35,
    fogNear: 120,
    fogFar: 1400,
    exposure: 1.05,
    pine: "#7fa094",
    pineDark: "#567868",
    trees: 1.8,
    treeGap: 5,
    flakes: 1.1,
    flakeFall: 0.55,
    flakeSize: 0.28,
  },
  {
    ...CLASSIC,
    id: "alpine",
    name: "High alpine",
    emoji: "🏔️",
    horizon: "#e6f0ff",
    zenith: "#2d68cc",
    glow: [1.0, 0.92, 0.8],
    sunDir: [0.6, 0.5, 0.62],
    sunColor: 0xfff4e6,
    sunIntensity: 3.0,
    fogNear: 400,
    fogFar: 3200,
    exposure: 0.98,
    trees: 0.3,
    rocks: 3.5,
    mountainGap: 820,
    mountainHeight: [480, 900],
    mountainBase: "#71819a",
    flakes: 0.2,
  },
];

const START = Date.UTC(2026, 11, 19);
const DAY_MS = 86400000;

/** A shuffle of the themes for one week (cycle k). */
function cycle(k: number): number[] {
  const order = THEMES.map((_, i) => i);
  const r = rng(hashSeed(`pepe-rally-theme/${k}`));
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** The day's theme. Every theme comes round once a week, never twice in a row. */
export function themeFor(day: string): Theme {
  if (layoutFor(day) < 2) return CLASSIC;
  const n = Math.round((Date.parse(`${day}T00:00:00Z`) - START) / DAY_MS);
  const len = THEMES.length;
  const k = Math.floor(n / len);
  const order = cycle(k);
  if (k > 0) {
    const prevLast = cycle(k - 1)[len - 1];
    if (order[0] === prevLast) [order[0], order[1]] = [order[1], order[0]];
  }
  return THEMES[order[n - k * len]];
}
