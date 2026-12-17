/**
 * The leaderboard's server logic, kept free of any platform code so it runs the
 * same in the tests and in the Supabase edge function.
 *
 * A run only counts after the server replays the submitted key presses on that
 * day's track and sees it reach the finish. The time stored is the replayed one.
 */
import { RULES_VERSION, decodeInputs, encodeInputs, replay } from "../sim/car";
import { dayKey, makeTrack, Track } from "../sim/track";
import { parTicks } from "../sim/medals";

export interface Row {
  player: string;
  name: string;
  color: string;
  ticks: number;
}

export interface Store {
  top(day: string, limit: number): Promise<Row[]>;
  count(day: string): Promise<number>;
  /** How many players beat this time. */
  faster(day: string, ticks: number): Promise<number>;
  get(day: string, player: string): Promise<Row | null>;
  /** Save a run, keeping the player's faster time if they already have one. */
  save(day: string, row: Row, inputs: string, par: number): Promise<void>;
  ghost(day: string, rank: number): Promise<(Row & { inputs: string }) | null>;
  ghostOf(day: string, player: string): Promise<(Row & { inputs: string }) | null>;
  /** A driver's results per day, newest first (each day's final standings). */
  profile(player: string): Promise<ProfileDay[]>;
  /** Podium counts over the days before `before`. */
  hall(before: string): Promise<HallRow[]>;
}

export interface ProfileDay {
  day: string;
  ticks: number;
  par: number | null;
  rank: number;
  total: number;
  name: string;
  color: string;
}

export interface HallRow {
  player: string;
  name: string;
  color: string;
  firsts: number;
  seconds: number;
  thirds: number;
  days: number;
}

export interface Reply {
  status: number;
  body: unknown;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const PLAYER_RE = /^[a-z0-9]{8,40}$/;
const MAX_BODY = 120_000;

/** Days that still accept runs: today and yesterday (a run started before midnight). */
export function openDays(now: Date): string[] {
  return [dayKey(now), dayKey(new Date(now.getTime() - 24 * 3600 * 1000))];
}

export function cleanName(n: unknown): string | null {
  if (typeof n !== "string") return null;
  // Letters, digits, spaces and a little punctuation; no control characters.
  const s = n
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N} _.\-'!?]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16);
  return s.length ? s : null;
}

const trackCache = new Map<string, Track>();
function trackFor(day: string) {
  let t = trackCache.get(day);
  if (!t) {
    t = makeTrack(day);
    trackCache.set(day, t);
    if (trackCache.size > 4) trackCache.delete(trackCache.keys().next().value as string);
  }
  return t;
}

const rank = (rows: Row[]) => rows.map((r, i) => ({ rank: i + 1, ...r }));

export async function handle(method: string, url: URL, rawBody: string | null, store: Store, now = new Date()): Promise<Reply> {
  if (method === "GET") {
    const day = url.searchParams.get("day") || dayKey(now);
    if (!DAY_RE.test(day)) return { status: 400, body: { error: "bad day" } };
    const of = url.searchParams.get("ghost_player");
    if (of) {
      if (!PLAYER_RE.test(of)) return { status: 400, body: { error: "bad player id" } };
      const g = await store.ghostOf(day, of);
      return { status: 200, body: g ? { name: g.name, color: g.color, ticks: g.ticks, inputs: g.inputs } : null };
    }
    const prof = url.searchParams.get("profile");
    if (prof) {
      if (!PLAYER_RE.test(prof)) return { status: 400, body: { error: "bad player id" } };
      const days = await store.profile(prof);
      const today = dayKey(now);
      const done = days.filter((d) => d.day < today);
      const count = (r: number) => done.filter((d) => d.rank === r).length;
      return {
        status: 200,
        body: {
          player: prof,
          name: days[0]?.name ?? null,
          color: days[0]?.color ?? null,
          podium: { firsts: count(1), seconds: count(2), thirds: count(3) },
          days,
        },
      };
    }
    if (url.searchParams.has("hall")) {
      const today = dayKey(now);
      return { status: 200, body: { before: today, rows: await store.hall(today) } };
    }
    const ghost = url.searchParams.get("ghost");
    if (ghost) {
      const r = Math.max(1, Math.min(100, parseInt(ghost, 10) || 1));
      const g = await store.ghost(day, r);
      return { status: 200, body: g ? { name: g.name, color: g.color, ticks: g.ticks, inputs: g.inputs } : null };
    }
    const [top, total] = await Promise.all([store.top(day, 50), store.count(day)]);
    const player = url.searchParams.get("player");
    let me = null;
    if (player && PLAYER_RE.test(player)) {
      const row = await store.get(day, player);
      if (row) me = { rank: (await store.faster(day, row.ticks)) + 1, ...row };
    }
    return { status: 200, body: { day, total, entries: rank(top), me } };
  }

  if (method !== "POST") return { status: 405, body: { error: "method not allowed" } };
  if (!rawBody || rawBody.length > MAX_BODY) return { status: 413, body: { error: "run too long" } };
  let b: Record<string, unknown>;
  try {
    b = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: { error: "bad json" } };
  }
  // A page loaded before a game update drives with the old rules: its run can't be checked.
  if ((typeof b.v === "number" ? b.v : 1) !== RULES_VERSION)
    return { status: 409, body: { error: "The game was just updated — refresh the page to race the new track." } };
  const day = typeof b.day === "string" ? b.day : "";
  if (!openDays(now).includes(day)) return { status: 400, body: { error: "That track is closed — a new one is up today." } };
  const name = cleanName(b.name);
  if (!name) return { status: 400, body: { error: "Pick a name first." } };
  const color = typeof b.color === "string" && COLOR_RE.test(b.color) ? b.color.toLowerCase() : "#3fae5a";
  const player = typeof b.player === "string" && PLAYER_RE.test(b.player) ? b.player : null;
  if (!player) return { status: 400, body: { error: "bad player id" } };
  const packed = typeof b.inputs === "string" ? b.inputs : "";
  const inputs = decodeInputs(packed);
  if (!inputs) return { status: 400, body: { error: "bad inputs" } };

  const track = trackFor(day);
  const result = replay(track, inputs);
  if (result.finished === null) return { status: 422, body: { error: "That run doesn't reach the finish when replayed." } };
  const ticks = result.finished;
  // Store only the presses up to the finish line.
  const trimmed = encodeInputs(inputs.subarray(0, ticks));

  const before = await store.get(day, player);
  const improved = !before || ticks < before.ticks;
  if (improved || before?.name !== name || before?.color !== color) {
    await store.save(day, { player, name, color, ticks: improved ? ticks : before!.ticks }, trimmed, parTicks(track));
  }
  const best = improved ? ticks : before!.ticks;
  const r = (await store.faster(day, best)) + 1;
  return { status: 200, body: { ok: true, ticks, best, rank: r, improved } };
}

/** An in-memory store, for tests and local development. */
export function memoryStore(): Store & { rows: Map<string, Row & { inputs: string; par?: number }> } {
  const rows = new Map<string, Row & { inputs: string; par?: number }>();
  const ofDay = (day: string) =>
    [...rows.entries()]
      .filter(([k]) => k.startsWith(day + "|"))
      .map(([, v]) => v)
      .sort((a, b) => a.ticks - b.ticks);
  return {
    rows,
    top: async (day, limit) => ofDay(day).slice(0, limit).map(({ inputs: _i, ...r }) => r),
    count: async (day) => ofDay(day).length,
    faster: async (day, ticks) => ofDay(day).filter((r) => r.ticks < ticks).length,
    get: async (day, player) => {
      const r = rows.get(`${day}|${player}`);
      if (!r) return null;
      const { inputs: _i, ...row } = r;
      return row;
    },
    save: async (day, row, inputs, par) => {
      const k = `${day}|${row.player}`;
      const old = rows.get(k);
      if (old && old.ticks <= row.ticks) rows.set(k, { ...old, name: row.name, color: row.color, par });
      else rows.set(k, { ...row, inputs, par });
    },
    ghost: async (day, r) => ofDay(day)[r - 1] ?? null,
    ghostOf: async (day, player) => rows.get(`${day}|${player}`) ?? null,
    profile: async (player) => {
      const out: ProfileDay[] = [];
      for (const [k, v] of rows) {
        if (v.player !== player) continue;
        const day = k.split("|")[0];
        const all = ofDay(day);
        out.push({ day, ticks: v.ticks, par: v.par ?? null, rank: all.indexOf(v) + 1, total: all.length, name: v.name, color: v.color });
      }
      return out.sort((a, b) => (a.day < b.day ? 1 : -1));
    },
    hall: async (before) => {
      const by = new Map<string, HallRow>();
      const days = new Set([...rows.keys()].map((k) => k.split("|")[0]).filter((d) => d < before));
      for (const day of [...days].sort()) {
        ofDay(day).forEach((r, i) => {
          const h = by.get(r.player) ?? { player: r.player, name: r.name, color: r.color, firsts: 0, seconds: 0, thirds: 0, days: 0 };
          h.name = r.name;
          h.color = r.color;
          h.days++;
          if (i === 0) h.firsts++;
          if (i === 1) h.seconds++;
          if (i === 2) h.thirds++;
          by.set(r.player, h);
        });
      }
      return [...by.values()]
        .filter((h) => h.firsts + h.seconds + h.thirds > 0)
        .sort((a, b) => b.firsts - a.firsts || b.seconds - a.seconds || b.thirds - a.thirds || b.days - a.days);
    },
  };
}
