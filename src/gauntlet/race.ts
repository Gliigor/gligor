import { hashString } from "./rng";
import { PENALTY_MS } from "./contract";

/** Same alphabet as the frog games' rooms (no I, L, O): 4 letters, also a valid relay room. */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ";
export const CODE_LENGTH = 4;

export const cleanCode = (raw: string) =>
  raw
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .split("")
    .filter((c) => CODE_ALPHABET.includes(c))
    .join("")
    .slice(0, CODE_LENGTH);

export const isCode = (raw: string) => cleanCode(raw).length === CODE_LENGTH && cleanCode(raw) === raw;

export function randomCode(): string {
  const bytes = new Uint32Array(CODE_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

/** The same code for everyone on a given (local) date: today's daily run. */
export function dailyCode(date = new Date()): string {
  const key = `daily:${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  let h = hashString(key);
  let out = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    out += CODE_ALPHABET[h % CODE_ALPHABET.length];
    h = Math.floor(h / CODE_ALPHABET.length) ^ hashString(out + key);
    h >>>= 0;
  }
  return out;
}

export type Outcome = "solved" | "failed" | "skipped";

export interface Split {
  id: string;
  ms: number;
  outcome: Outcome;
  detail?: string;
}

export interface RunResult {
  name: string;
  code: string;
  plan: string[];
  splits: Split[];
  finishedAt: number;
}

export const penaltyOf = (splits: Split[]) => splits.filter((s) => s.outcome !== "solved").length * PENALTY_MS;
export const rawOf = (splits: Split[]) => splits.reduce((a, s) => a + s.ms, 0);
export const totalOf = (splits: Split[]) => rawOf(splits) + penaltyOf(splits);

// ------------------------------------------------------------ links

const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));

const OUTCOME_CHAR: Record<Outcome, string> = { solved: "s", failed: "f", skipped: "k" };
const CHAR_OUTCOME: Record<string, Outcome> = { s: "solved", f: "failed", k: "skipped" };

/** Compact, URL-safe form of a finished run, for "beat my time" links. */
export function encodeResult(r: RunResult): string {
  const body = {
    v: 1,
    n: r.name.slice(0, 16),
    c: r.code,
    g: r.plan.join("."),
    s: r.splits.map((s) => `${Math.round(s.ms / 100)}${OUTCOME_CHAR[s.outcome]}`).join(""),
    f: Math.round(r.finishedAt / 1000),
  };
  return b64url(JSON.stringify(body));
}

export function decodeResult(raw: string | null | undefined): RunResult | null {
  if (!raw) return null;
  try {
    const b = JSON.parse(unb64url(raw));
    if (b?.v !== 1 || typeof b.n !== "string" || typeof b.c !== "string" || typeof b.g !== "string" || typeof b.s !== "string")
      return null;
    const plan = b.g.split(".").filter(Boolean);
    const parts = b.s.match(/\d+[sfk]/g) ?? [];
    if (!isCode(b.c) || parts.length !== plan.length) return null;
    const splits = parts.map((p: string, i: number) => ({
      id: plan[i],
      ms: Number(p.slice(0, -1)) * 100,
      outcome: CHAR_OUTCOME[p.slice(-1)],
    }));
    return { name: b.n.slice(0, 16) || "Friend", code: b.c, plan, splits, finishedAt: Number(b.f) * 1000 || 0 };
  } catch {
    return null;
  }
}

/** Absolute link to a race (optionally carrying the sender's result). */
export function raceLink(code: string, plan: string[], result?: RunResult): string {
  const params = new URLSearchParams();
  if (plan.length) params.set("g", plan.join("."));
  if (result) params.set("vs", encodeResult(result));
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#/gauntlet/race/${code}?${params.toString()}`;
}

export const parsePlan = (g: string | null): string[] | null => {
  if (!g) return null;
  const ids = g.split(".").filter((x) => /^[a-z0-9-]{1,32}$/.test(x));
  return ids.length ? ids : null;
};

// ------------------------------------------------------------ formatting

export function formatTime(ms: number, tenths = true): string {
  const neg = ms < 0;
  const t = Math.abs(ms);
  const m = Math.floor(t / 60000);
  const s = Math.floor((t % 60000) / 1000);
  const d = Math.floor((t % 1000) / 100);
  return `${neg ? "-" : ""}${m}:${String(s).padStart(2, "0")}${tenths ? `.${d}` : ""}`;
}

export const OUTCOME_EMOJI: Record<Outcome, string> = { solved: "🟩", failed: "🟥", skipped: "⬛" };

export function shareText(r: RunResult, link: string): string {
  const pen = penaltyOf(r.splits);
  return [
    `Gauntlet ${r.code} · ${formatTime(totalOf(r.splits))}${pen ? ` (incl. +${pen / 60000}:00 penalty)` : ""}`,
    r.splits.map((s) => OUTCOME_EMOJI[s.outcome]).join(""),
    `Beat me: ${link}`,
  ].join("\n");
}

// ------------------------------------------------------------ local storage

const read = <T,>(key: string): T | null => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode or full: the run still works, it just won't survive a reload */
  }
};

export const storage = {
  name: () => read<string>("gauntlet:name") ?? "",
  setName: (n: string) => write("gauntlet:name", n),
  pid: () => {
    let id = read<string>("gauntlet:pid");
    if (!id) {
      id = `p${Math.random().toString(36).slice(2, 10)}`;
      write("gauntlet:pid", id);
    }
    return id;
  },
  run: (code: string, plan: string[]) => read<ActiveRun>(`gauntlet:run:${code}:${plan.join(".")}`),
  setRun: (run: ActiveRun | null, code: string, plan: string[]) => write(`gauntlet:run:${code}:${plan.join(".")}`, run),
  result: (code: string, plan: string[]) => read<RunResult>(`gauntlet:result:${code}:${plan.join(".")}`),
  setResult: (r: RunResult) => write(`gauntlet:result:${r.code}:${r.plan.join(".")}`, r),
  rivals: (code: string, plan: string[]) => read<RunResult[]>(`gauntlet:rivals:${code}:${plan.join(".")}`) ?? [],
  addRival: (r: RunResult) => {
    const key = `gauntlet:rivals:${r.code}:${r.plan.join(".")}`;
    const list = (read<RunResult[]>(key) ?? []).filter((x) => x.name !== r.name);
    write(key, [...list, r].slice(-8));
  },
};

/** A run in progress, saved so a reload resumes it (the clock keeps running). */
export interface ActiveRun {
  startedAt: number;
  roundStartedAt: number;
  splits: Split[];
}
