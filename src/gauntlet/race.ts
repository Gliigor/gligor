import { PENALTY_MS } from "./contract";

import { BASE_PATH, GAME_NAME } from "./brand";

/**
 * Run codes are 4 letters and count up like numbers: AAAA is run #1, AAAB is
 * run #2, … ZZZZ is the last. Each code seeds its own run. A code is also a
 * valid relay room, so racing a friend uses the same codes.
 */
export const CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const CODE_LENGTH = 4;
export const RUN_COUNT = CODE_ALPHABET.length ** CODE_LENGTH;

/** Run index (0-based) → code. */
export function codeOf(index: number): string {
  let n = ((Math.floor(index) % RUN_COUNT) + RUN_COUNT) % RUN_COUNT;
  let out = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    out = CODE_ALPHABET[n % CODE_ALPHABET.length] + out;
    n = Math.floor(n / CODE_ALPHABET.length);
  }
  return out;
}

/** Code → run index (0-based). */
export function indexOf(code: string): number {
  let n = 0;
  for (const ch of code) n = n * CODE_ALPHABET.length + CODE_ALPHABET.indexOf(ch);
  return n;
}

/** Human run number: AAAA is #1. */
export const runNumber = (code: string) => indexOf(code) + 1;

/** Day #1 of the daily puzzle (its run code is AAAA). One new run per local calendar day after that. */
const DAILY_EPOCH = Date.UTC(2026, 10, 30);
/** How many past days the archive offers. */
export const ARCHIVE_DAYS = 30;

/** Index (0-based) of the day's run; today is the highest playable one. */
export function dailyIndex(date = new Date()): number {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.max(0, Math.round((day - DAILY_EPOCH) / 86_400_000)) % RUN_COUNT;
}
export const dailyCode = (date = new Date()) => codeOf(dailyIndex(date));

/** The calendar day of a run index (local date, at noon so time zones can't shift it). */
export function dayOf(index: number): Date {
  const d = new Date(DAILY_EPOCH + index * 86_400_000);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12);
}

/** "Sunday 13 December" */
export const dayLabel = (index: number, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) =>
  dayOf(index).toLocaleDateString("en-GB", opts);

/** Is this code a day that has already started (today or earlier)? */
export const isPlayableDay = (code: string, now = new Date()) => indexOf(code) <= dailyIndex(now);

export const cleanCode = (raw: string) =>
  raw
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .split("")
    .filter((c) => CODE_ALPHABET.includes(c))
    .join("")
    .slice(0, CODE_LENGTH);

export const isCode = (raw: string) => cleanCode(raw).length === CODE_LENGTH && cleanCode(raw) === raw;

export type Outcome = "solved" | "failed" | "skipped";

export interface Split {
  id: string;
  ms: number;
  outcome: Outcome;
  detail?: string;
  /** Time bonus (negative) or penalty (positive) for this round, in ms. */
  adj?: number;
}

export interface RunResult {
  /** Per finish, shared in links. A live participant's persistent ID stays out of links. */
  resultId?: string;
  name: string;
  code: string;
  plan: string[];
  splits: Split[];
  finishedAt: number;
}

export type Rival = RunResult & { participantId?: string };

// Old links lack IDs. Their canonical result is enough to recognise a repeated link.
const resultKey = (r: RunResult) => r.resultId ?? encodeResult(r);
export const rivalKey = (r: Rival) => r.participantId ? `live:${r.participantId}` : `link:${resultKey(r)}`;

export function updateRivals(list: Rival[], result: RunResult, participantId?: string): Rival[] {
  const key = resultKey(result);
  const live = participantId ? list.findIndex((r) => r.participantId === participantId) : -1;
  const linked = list.findIndex((r) => (!participantId || !r.participantId) && resultKey(r) === key);
  // Receiving a link after the matching live finish must preserve the live ID.
  if (!participantId && linked >= 0) return list;
  const index = live >= 0 ? live : linked;
  const next = { ...result, participantId };
  if (index < 0) return [...list, next].slice(-8);
  return list.map((r, i) => i === index ? next : r).filter((_, i) => i === index || i !== linked);
}

/** A round's bonus (negative) or penalty (positive). Results from before bonuses existed used a flat minute. */
export const adjOf = (s: Split) => (typeof s.adj === "number" ? s.adj : s.outcome === "solved" ? 0 : PENALTY_MS);
/** Sum of all bonuses and penalties; negative when the bonuses win. */
export const penaltyOf = (splits: Split[]) => splits.reduce((a, s) => a + adjOf(s), 0);
export const rawOf = (splits: Split[]) => splits.reduce((a, s) => a + s.ms, 0);
export const totalOf = (splits: Split[]) => Math.max(0, rawOf(splits) + penaltyOf(splits));

/** Equal adjusted times share a place, irrespective of which player is looking. */
export function standings(me: RunResult, rivals: RunResult[]) {
  const board = [me, ...rivals]
    .map((r) => ({ r, you: r === me, ms: totalOf(r.splits) }))
    .sort((a, b) => a.ms - b.ms || a.r.name.localeCompare(b.r.name));
  return board.map((row) => ({ ...row, rank: 1 + board.findIndex((other) => other.ms === row.ms) }));
}

/** "-0:15" / "+1:30" for a bonus or penalty. */
export const formatAdj = (ms: number) => `${ms < 0 ? "−" : "+"}${formatTime(Math.abs(ms), false)}`;

// ------------------------------------------------------------ links

const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));

const OUTCOME_CHAR: Record<Outcome, string> = { solved: "s", failed: "f", skipped: "k" };
const CHAR_OUTCOME: Record<string, Outcome> = { s: "solved", f: "failed", k: "skipped" };

/** Compact, URL-safe form of a finished run, for "beat my time" links. */
export function encodeResult(r: RunResult): string {
  const body = {
    v: 2,
    id: r.resultId,
    n: r.name.slice(0, 16),
    c: r.code,
    g: r.plan.join("."),
    // Keep v2 tenths for older clients. New clients also use the exact splits
    // so a close race has the same winner locally, over the relay and by link.
    s: r.splits.map((s) => `${Math.round(s.ms / 100)}${OUTCOME_CHAR[s.outcome]}${Math.round(adjOf(s) / 1000)}`).join(","),
    m: r.splits.map((s) => s.ms),
    f: Math.round(r.finishedAt / 1000),
  };
  return b64url(JSON.stringify(body));
}

export function decodeResult(raw: string | null | undefined): RunResult | null {
  if (!raw) return null;
  try {
    const b = JSON.parse(unb64url(raw));
    if ((b?.v !== 1 && b?.v !== 2) || typeof b.n !== "string" || typeof b.c !== "string" || typeof b.g !== "string" || typeof b.s !== "string")
      return null;
    const plan = b.g.split(".").filter(Boolean);
    let splits: Split[];
    if (b.v === 1) {
      const parts: string[] = b.s.match(/\d+[sfk]/g) ?? [];
      splits = parts.map((p, i) => ({ id: plan[i], ms: Number(p.slice(0, -1)) * 100, outcome: CHAR_OUTCOME[p.slice(-1)] }));
    } else {
      const parts: string[] = b.s.split(",");
      if (!parts.every((p) => /^\d+[sfk]-?\d+$/.test(p))) return null;
      if (b.m !== undefined && (!Array.isArray(b.m) || b.m.length !== parts.length)) return null;
      splits = parts.map((p, i) => {
        const [, tenths, o, adj] = p.match(/^(\d+)([sfk])(-?\d+)$/)!;
        const ms = b.m ? b.m[i] : Number(tenths) * 100;
        if (!Number.isSafeInteger(ms) || ms < 0 || Math.round(ms / 100) !== Number(tenths)) throw new Error("Invalid split time");
        return { id: plan[i], ms, outcome: CHAR_OUTCOME[o], adj: Number(adj) * 1000 };
      });
    }
    if (!isCode(b.c) || splits.length !== plan.length) return null;
    const resultId = typeof b.id === "string" && /^[a-z0-9-]{1,64}$/i.test(b.id) ? b.id : undefined;
    return { resultId, name: b.n.slice(0, 16) || "Friend", code: b.c, plan, splits, finishedAt: Number(b.f) * 1000 || 0 };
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
  return `${base}#${BASE_PATH}/race/${code}?${params.toString()}`;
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

/** Show the precision used to decide close finishes, including sub-tenth gaps. */
export const formatFinish = (ms: number) => `${formatTime(ms, false)}.${String(ms % 1000).padStart(3, "0")}`;

export const OUTCOME_EMOJI: Record<Outcome, string> = { solved: "🟩", failed: "🟥", skipped: "⬛" };

/** Green for a solve with a bonus, yellow for a solve that still cost time, red/black for misses and skips. */
export const splitEmoji = (s: Split) => (s.outcome === "solved" && adjOf(s) > 0 ? "🟨" : OUTCOME_EMOJI[s.outcome]);

export function shareText(r: RunResult, link: string): string {
  const adj = penaltyOf(r.splits);
  return [
    `${GAME_NAME} #${runNumber(r.code)} · ${dayLabel(indexOf(r.code), { day: "numeric", month: "short" })} · ${formatTime(totalOf(r.splits))}${adj ? ` (incl. ${formatAdj(adj)} ${adj < 0 ? "bonus" : "penalty"})` : ""}`,
    r.splits.map(splitEmoji).join(""),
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
  clearResult: (code: string, plan: string[]) => write(`gauntlet:result:${code}:${plan.join(".")}`, null),
  /** Best finished time for a run (any puzzle list), for the run picker. */
  best: (code: string) => read<RunBest>(`gauntlet:best:${code}`),
  recordBest: (r: RunResult) => {
    const key = `gauntlet:best:${r.code}`;
    const prev = read<RunBest>(key);
    const ms = totalOf(r.splits);
    const plan = r.plan.join(".");
    if (!prev || ms < prev.ms) write(key, { ms, plan, at: r.finishedAt, plays: (prev?.plays ?? 0) + 1 });
    else write(key, { ...prev, plays: (prev.plays ?? 1) + 1 });
  },
  /** The run the player is "on" in the numbered sequence. */
  currentIndex: () => read<number>("gauntlet:current") ?? 0,
  setCurrentIndex: (i: number) => write("gauntlet:current", i),
  rivals: (code: string, plan: string[]) => read<Rival[]>(`gauntlet:rivals:${code}:${plan.join(".")}`) ?? [],
  addRival: (r: RunResult, participantId?: string) => {
    const key = `gauntlet:rivals:${r.code}:${r.plan.join(".")}`;
    write(key, updateRivals(read<Rival[]>(key) ?? [], r, participantId));
  },
};

export interface RunBest {
  ms: number;
  /** Puzzle list the best time was set on. */
  plan: string;
  at: number;
  plays: number;
}

/**
 * A run in progress, saved so a reload resumes it. The clock only runs while a
 * puzzle is being played ("playing"); between puzzles ("break") it stops.
 */
export interface ActiveRun {
  startedAt: number;
  roundStartedAt: number;
  splits: Split[];
  stage?: "playing" | "break";
}

/** Time on the clock so far: finished rounds, bonuses/penalties, and the puzzle being played now. */
export const clockOf = (run: ActiveRun, now = Date.now()) =>
  Math.max(0, rawOf(run.splits) + penaltyOf(run.splits) + (run.stage === "break" ? 0 : Math.max(0, now - run.roundStartedAt)));
