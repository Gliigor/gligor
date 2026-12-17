/**
 * The leaderboard's server logic, kept free of any platform code so it runs the
 * same in the tests and in the Supabase edge function.
 *
 * A run only counts after the server replays the submitted key presses on that
 * day's track and sees it reach the finish. The time stored is the replayed one.
 */
import { RULES_VERSION, decodeInputs, encodeInputs, replay } from "../sim/car";
import { dayKey, makeTrack, Track } from "../sim/track";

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
  save(day: string, row: Row, inputs: string): Promise<void>;
  ghost(day: string, rank: number): Promise<(Row & { inputs: string }) | null>;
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

  const result = replay(trackFor(day), inputs);
  if (result.finished === null) return { status: 422, body: { error: "That run doesn't reach the finish when replayed." } };
  const ticks = result.finished;
  // Store only the presses up to the finish line.
  const trimmed = encodeInputs(inputs.subarray(0, ticks));

  const before = await store.get(day, player);
  const improved = !before || ticks < before.ticks;
  if (improved || before?.name !== name || before?.color !== color) {
    await store.save(day, { player, name, color, ticks: improved ? ticks : before!.ticks }, trimmed);
  }
  const best = improved ? ticks : before!.ticks;
  const r = (await store.faster(day, best)) + 1;
  return { status: 200, body: { ok: true, ticks, best, rank: r, improved } };
}

/** An in-memory store, for tests and local development. */
export function memoryStore(): Store & { rows: Map<string, Row & { inputs: string }> } {
  const rows = new Map<string, Row & { inputs: string }>();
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
    save: async (day, row, inputs) => {
      const k = `${day}|${row.player}`;
      const old = rows.get(k);
      if (old && old.ticks <= row.ticks) rows.set(k, { ...old, name: row.name, color: row.color });
      else rows.set(k, { ...row, inputs });
    },
    ghost: async (day, r) => ofDay(day)[r - 1] ?? null,
  };
}
