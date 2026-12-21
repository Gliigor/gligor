/**
 * The leaderboard's server logic, kept free of any platform code so it runs the
 * same in the tests and in the Supabase edge function.
 *
 * A run only counts after the server replays the submitted key presses on that
 * day's track and sees it reach the finish. The time stored is the replayed one.
 */
import { decodeInputs, encodeInputs, replay, rulesFor } from "../sim/car";
import { dayKey, makeTrack, Track } from "../sim/track";
import { parTicks } from "../sim/medals";

export interface Row {
  player: string;
  name: string;
  color: string;
  ticks: number;
}

export interface Account {
  id: string;
  email: string;
  player: string;
  created_at: string;
  /** Driver name picked once for the account. */
  name?: string | null;
}

/** Email-link accounts. Tokens are only ever stored as SHA-256 hashes. */
export interface AccountStore {
  /** codeHash: hash of the 4-digit code sent with the link (same row, so using one uses both). */
  addLoginToken(hash: string, email: string, expires: Date, codeHash?: string): Promise<void>;
  loginTokensSince(email: string, since: Date): Promise<number>;
  /** Mark a login token used; returns its email if it was valid, unused and not expired. */
  useLoginToken(hash: string): Promise<string | null>;
  /**
   * Try the 4-digit code from the newest unused email for this address. Returns the email on a match.
   * A wrong guess counts against the code (5 tries) and the address (10 a day), so codes can't be guessed.
   */
  useLoginCode(email: string, codeHash: string): Promise<string | null>;
  accountByEmail(email: string): Promise<Account | null>;
  /** The account that owns this driver id, also through an old guest id that was merged into it. */
  accountByPlayer(player: string): Promise<Account | null>;
  createAccount(email: string, player: string): Promise<Account>;
  setAccountName(id: string, name: string): Promise<void>;
  addSession(hash: string, accountId: string): Promise<void>;
  accountBySession(hash: string): Promise<Account | null>;
  dropSession(hash: string): Promise<void>;
  /** Move one driver id's runs onto another, keeping the faster time per day. */
  mergePlayer(from: string, to: string): Promise<void>;
  firstDay(player: string): Promise<string | null>;
  lastLook(player: string): Promise<{ name: string; color: string } | null>;
}

export interface Deps {
  /** Sends the login email; resolves false if it couldn't be sent. Missing = email login is off. */
  sendLoginEmail?: (to: string, link: string, code: string) => Promise<boolean>;
  /** Where login links point. */
  linkBase?: string;
}

export interface Store extends AccountStore {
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
const EMAIL_RE = /^[^\s@<>()",;:]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;
const TOKEN_RE = /^[0-9a-f]{48}$/;
const CODE_RE = /^\d{4}$/;
export const codeHash = (email: string, code: string) => sha256(`pepe-rally-code/${email}/${code}`);
/** A uniformly random 4-digit code, 0000–9999. */
export function randomCode() {
  const b = new Uint32Array(1);
  do crypto.getRandomValues(b);
  while (b[0] >= 4294960000); // drop the tail so every code is equally likely
  return String(b[0] % 10000).padStart(4, "0");
}
const SESSION_RE = /^[0-9a-f]{64}$/;
const LOGIN_TTL_MIN = 30;
const LOGINS_PER_15_MIN = 3;

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export const randomHex = (bytes: number) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
export async function sha256(s: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))));
}

async function accountInfo(store: Store, a: Account) {
  const [firstDay, look] = await Promise.all([store.firstDay(a.player), store.lastLook(a.player)]);
  return { email: a.email, player: a.player, since: a.created_at.slice(0, 10), firstDay, name: a.name || look?.name || null, color: look?.color ?? null };
}

async function handleAccount(action: string, b: Record<string, unknown>, store: Store, now: Date, deps: Deps): Promise<Reply> {
  const str = (k: string) => (typeof b[k] === "string" ? (b[k] as string) : "");
  if (action === "login") {
    const email = str("email").trim().toLowerCase();
    if (email.length > 254 || !EMAIL_RE.test(email)) return { status: 400, body: { error: "That doesn't look like an email address." } };
    if (!deps.sendLoginEmail) return { status: 503, body: { error: "Email login isn't switched on yet — try again later." } };
    if ((await store.loginTokensSince(email, new Date(now.getTime() - 15 * 60_000))) >= LOGINS_PER_15_MIN)
      return { status: 429, body: { error: "We just sent you a few codes — check your inbox (and spam), or try again in 15 minutes." } };
    const token = randomHex(24);
    const code = randomCode();
    await store.addLoginToken(await sha256(token), email, new Date(now.getTime() + LOGIN_TTL_MIN * 60_000), await codeHash(email, code));
    const link = `${deps.linkBase ?? "https://gligor.xyz"}/#/rally?login=${token}`;
    if (!(await deps.sendLoginEmail(email, link, code))) return { status: 502, body: { error: "Couldn't send the email — try again in a moment." } };
    return { status: 200, body: { ok: true } };
  }
  if (action === "verify" || action === "verify_code") {
    let email: string | null;
    if (action === "verify_code") {
      const addr = str("email").trim().toLowerCase();
      const code = str("code").trim();
      if (!EMAIL_RE.test(addr) || !CODE_RE.test(code)) return { status: 400, body: { error: "Type the 4 digits from the email." } };
      email = await store.useLoginCode(addr, await codeHash(addr, code));
      if (!email) return { status: 400, body: { error: "That code is wrong or has expired. Check the newest email, or ask for a new code." } };
    } else {
      const token = str("token");
      if (!TOKEN_RE.test(token)) return { status: 400, body: { error: "That login link isn't valid." } };
      email = await store.useLoginToken(await sha256(token));
      if (!email) return { status: 400, body: { error: "This login link has expired or was already used — ask for a new one." } };
    }
    const anon = PLAYER_RE.test(str("player")) ? str("player") : null;
    // The name typed on this device (as a guest), used if the account has none yet.
    const guestName = cleanName(b.name);
    const anonFree = anon ? !(await store.accountByPlayer(anon)) : false;
    let acc = await store.accountByEmail(email);
    if (!acc) {
      // A new account keeps this browser's driver id, so today's times come along.
      acc = await store.createAccount(email, anon && anonFree ? anon : randomHex(10));
    } else if (anon && anonFree && anon !== acc.player) {
      // Logging in on another browser: bring its anonymous times over.
      // The login code is already used up, so a failed merge must not block the login.
      try {
        await store.mergePlayer(anon, acc.player);
      } catch (e) {
        console.error("merge", e);
      }
    }
    if (!acc.name && guestName) {
      await store.setAccountName(acc.id, guestName);
      acc = { ...acc, name: guestName };
    }
    const session = randomHex(32);
    await store.addSession(await sha256(session), acc.id);
    return { status: 200, body: { ok: true, session, account: await accountInfo(store, acc) } };
  }
  const session = str("session");
  if (action === "me") {
    const acc = SESSION_RE.test(session) ? await store.accountBySession(await sha256(session)) : null;
    if (!acc) return { status: 401, body: { error: "You're logged out." } };
    return { status: 200, body: { ok: true, account: await accountInfo(store, acc) } };
  }
  if (action === "set_name") {
    const acc = SESSION_RE.test(session) ? await store.accountBySession(await sha256(session)) : null;
    if (!acc) return { status: 401, body: { error: "You're logged out." } };
    const name = cleanName(b.name);
    if (!name) return { status: 400, body: { error: "Pick a name with letters or numbers." } };
    await store.setAccountName(acc.id, name);
    return { status: 200, body: { ok: true, account: await accountInfo(store, { ...acc, name }) } };
  }
  if (action === "logout") {
    if (SESSION_RE.test(session)) await store.dropSession(await sha256(session));
    return { status: 200, body: { ok: true } };
  }
  return { status: 400, body: { error: "unknown action" } };
}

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

export async function handle(method: string, url: URL, rawBody: string | null, store: Store, now = new Date(), deps: Deps = {}): Promise<Reply> {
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
      const [firstDay, acc] = await Promise.all([store.firstDay(prof), store.accountByPlayer(prof)]);
      return {
        status: 200,
        body: {
          player: prof,
          firstDay,
          member: !!acc,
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
  if (typeof b.action === "string") return handleAccount(b.action, b, store, now, deps);
  const day = typeof b.day === "string" ? b.day : "";
  if (!openDays(now).includes(day)) return { status: 400, body: { error: "That track is closed — a new one is up today." } };
  // A page loaded before a game update drives with the old rules: its run can't be checked.
  if ((typeof b.v === "number" ? b.v : 1) !== rulesFor(day))
    return { status: 409, body: { error: "The game was just updated — refresh the page to race the new track." } };
  const name = cleanName(b.name);
  if (!name) return { status: 400, body: { error: "Pick a name first." } };
  const color = typeof b.color === "string" && COLOR_RE.test(b.color) ? b.color.toLowerCase() : "#3fae5a";
  const guestOrOwn = typeof b.player === "string" && PLAYER_RE.test(b.player) ? b.player : null;
  if (!guestOrOwn) return { status: 400, body: { error: "bad player id" } };
  // A driver with an account can only race from a browser that's logged in to it.
  let player = guestOrOwn;
  const owner = await store.accountByPlayer(guestOrOwn);
  if (owner) {
    // Always save under the account's own driver id, never an old guest id merged into it.
    player = owner.player;
    const sess = typeof b.session === "string" && SESSION_RE.test(b.session) ? await store.accountBySession(await sha256(b.session)) : null;
    if (!sess || sess.id !== owner.id) return { status: 403, body: { error: "This driver has an account — log in on the home screen to save your times." } };
  }
  const packed = typeof b.inputs === "string" ? b.inputs : "";
  const inputs = decodeInputs(packed);
  if (!inputs) return { status: 400, body: { error: "bad inputs" } };

  const track = trackFor(day);
  const result = replay(track, inputs);
  if (result.finished === null) return { status: 422, body: { error: "That run doesn't reach the finish when replayed." } };
  // The finish time, to a thousandth of a tick from rules 6 (so it can be fractional).
  const ticks = result.exact ?? result.finished;
  // Store only the presses up to the finish line.
  const trimmed = encodeInputs(inputs.subarray(0, result.finished));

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
export function memoryStore(clock: () => Date = () => new Date()): Store & {
  rows: Map<string, Row & { inputs: string; par?: number }>;
  sent: { to: string; link: string; code?: string }[];
} {
  const rows = new Map<string, Row & { inputs: string; par?: number }>();
  const tokens = new Map<string, { email: string; at: Date; expires: Date; used: boolean; code?: string; tries: number }>();
  const accounts: Account[] = [];
  const sessions = new Map<string, string>();
  /** Old guest driver id → account id, for guests merged into an account. */
  const aliases = new Map<string, string>();
  const ofPlayer = (player: string) => [...rows.entries()].filter(([, v]) => v.player === player);
  const ofDay = (day: string) =>
    [...rows.entries()]
      .filter(([k]) => k.startsWith(day + "|"))
      .map(([, v]) => v)
      .sort((a, b) => a.ticks - b.ticks);
  return {
    rows,
    sent: [],
    addLoginToken: async (hash, email, expires, code) => {
      tokens.set(hash, { email, at: clock(), expires, used: false, code, tries: 0 });
    },
    useLoginCode: async (email, code) => {
      const mine = [...tokens.values()].filter((t) => t.email === email);
      const dayAgo = clock().getTime() - 24 * 3600_000;
      if (mine.filter((t) => t.at.getTime() > dayAgo).reduce((n, t) => n + t.tries, 0) >= 10) return null;
      const t = mine.filter((t) => t.code).at(-1); // the newest email
      if (!t || t.used || t.expires < clock()) return null;
      if (!t || t.tries >= 5) return null;
      if (t.code !== code) {
        t.tries++;
        return null;
      }
      t.used = true;
      return email;
    },
    loginTokensSince: async (email, since) => [...tokens.values()].filter((t) => t.email === email && t.at >= since).length,
    useLoginToken: async (hash) => {
      const t = tokens.get(hash);
      if (!t || t.used || t.expires < clock()) return null;
      t.used = true;
      return t.email;
    },
    accountByEmail: async (email) => accounts.find((a) => a.email === email) ?? null,
    accountByPlayer: async (player) => accounts.find((a) => a.player === player) ?? accounts.find((a) => a.id === aliases.get(player)) ?? null,
    createAccount: async (email, player) => {
      const a = { id: String(accounts.length + 1), email, player, created_at: new Date().toISOString() };
      accounts.push(a);
      return a;
    },
    setAccountName: async (id, name) => {
      const a = accounts.find((x) => x.id === id);
      if (a) a.name = name;
    },
    addSession: async (hash, id) => {
      sessions.set(hash, id);
    },
    accountBySession: async (hash) => accounts.find((a) => a.id === sessions.get(hash)) ?? null,
    dropSession: async (hash) => {
      sessions.delete(hash);
    },
    mergePlayer: async (from, to) => {
      const acc = accounts.find((a) => a.player === to);
      if (acc && from !== to && !aliases.has(from)) aliases.set(from, acc.id);
      for (const [k, v] of ofPlayer(from)) {
        const day = k.split("|")[0];
        const kk = `${day}|${to}`;
        const old = rows.get(kk);
        if (!old || v.ticks < old.ticks) rows.set(kk, { ...v, player: to });
        rows.delete(k);
      }
    },
    firstDay: async (player) =>
      ofPlayer(player)
        .map(([k]) => k.split("|")[0])
        .sort()[0] ?? null,
    lastLook: async (player) => {
      const r = ofPlayer(player).pop();
      return r ? { name: r[1].name, color: r[1].color } : null;
    },
    top: async (day, limit) =>
      ofDay(day)
        .slice(0, limit)
        .map(({ inputs: _i, ...r }) => r),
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
