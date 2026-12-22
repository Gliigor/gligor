/** Talks to the leaderboard (a server that replays every run before it counts). */
import { MAX_TICKS, encodeInputs, decodeInputs, rulesFor } from "./sim/car";

const BASE = (import.meta.env.VITE_RALLY_API as string | undefined) || "/api/rally";

export interface BoardEntry {
  rank: number;
  name: string;
  color: string;
  ticks: number;
  player: string;
}

export interface Board {
  day: string;
  total: number;
  entries: BoardEntry[];
  me?: BoardEntry | null;
}

const LS_PLAYER = "pepe-rally/player";
const LS_SESSION = "pepe-rally/session";

/** A random id for this browser, so your best time replaces your older ones. */
export function playerId(): string {
  try {
    let id = localStorage.getItem(LS_PLAYER);
    if (!id || !/^[a-z0-9]{16,40}$/.test(id)) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, "0"))
        .join("")
        .slice(0, 20);
      localStorage.setItem(LS_PLAYER, id);
    }
    return id;
  } catch {
    return "anon" + Math.random().toString(36).slice(2, 18);
  }
}

/** After logging in, this browser races as the account's driver. */
function setPlayerId(id: string) {
  try {
    localStorage.setItem(LS_PLAYER, id);
  } catch {
    /* ignore */
  }
}

export function getSession(): string | null {
  try {
    return localStorage.getItem(LS_SESSION);
  } catch {
    return null;
  }
}
function setSession(s: string | null) {
  try {
    if (s) localStorage.setItem(LS_SESSION, s);
    else localStorage.removeItem(LS_SESSION);
  } catch {
    /* ignore */
  }
}

export interface AccountInfo {
  email: string;
  player: string;
  /** When the account was made (YYYY-MM-DD). */
  since: string;
  /** Your first day on the leaderboard ("day #1"). */
  firstDay: string | null;
  name: string | null;
  color: string | null;
}

async function accountCall(body: Record<string, unknown>): Promise<{ ok: boolean; status?: number; error?: string; session?: string; account?: AccountInfo }> {
  const r = await fetch(BASE, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; session?: string; account?: AccountInfo };
  return r.ok ? { ...j, ok: true, status: r.status } : { ok: false, status: r.status, error: j.error || `HTTP ${r.status}` };
}

/** Email a login link. */
export const requestLogin = (email: string) => accountCall({ action: "login", email });

/** Finish logging in from the emailed link. */
export async function verifyLogin(token: string, name?: string): Promise<{ ok: boolean; error?: string; account?: AccountInfo }> {
  const r = await accountCall({ action: "verify", token, player: playerId(), name: name || undefined });
  if (r.ok && r.session && r.account) {
    setSession(r.session);
    setPlayerId(r.account.player);
  }
  return r;
}

/** Finish logging in with the 4-digit code from the email (handy when the email is on another device). */
export async function verifyCode(email: string, code: string, name?: string): Promise<{ ok: boolean; error?: string; account?: AccountInfo }> {
  const r = await accountCall({ action: "verify_code", email, code, player: playerId(), name: name || undefined });
  if (r.ok && r.session && r.account) {
    setSession(r.session);
    setPlayerId(r.account.player);
  }
  return r;
}

/** Who's logged in on this browser (null if nobody). */
export async function fetchMe(): Promise<AccountInfo | null> {
  const session = getSession();
  if (!session) return null;
  const r = await accountCall({ action: "me", session });
  if (!r.ok) {
    if (r.error === "You're logged out.") setSession(null);
    return null;
  }
  if (r.account) setPlayerId(r.account.player);
  return r.account ?? null;
}

/** Save the driver name on your account (shown on every device). */
export async function setAccountName(name: string): Promise<{ ok: boolean; error?: string; account?: AccountInfo }> {
  return accountCall({ action: "set_name", session: getSession(), name });
}

/** Log out: this browser goes back to racing as a new anonymous driver. */
export async function logout() {
  const session = getSession();
  setSession(null);
  try {
    localStorage.removeItem(LS_PLAYER);
  } catch {
    /* ignore */
  }
  if (session) await accountCall({ action: "logout", session }).catch(() => {});
}

export async function fetchBoard(day: string, player?: string): Promise<Board> {
  const q = new URLSearchParams({ day });
  if (player) q.set("player", player);
  const r = await fetch(`${BASE}?${q}`, { headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`leaderboard ${r.status}`);
  return (await r.json()) as Board;
}

export interface GhostData {
  name: string;
  color: string;
  ticks: number;
  inputs: Uint8Array;
}

/** A saved run: by place on today's board (1 = fastest) or by driver. */
export async function fetchGhost(day: string, who: number | { player: string } = 1): Promise<GhostData | null> {
  const q = new URLSearchParams({ day });
  if (typeof who === "number") q.set("ghost", String(who));
  else q.set("ghost_player", who.player);
  const r = await fetch(`${BASE}?${q}`);
  if (!r.ok) return null;
  const j = (await r.json()) as { name: string; color: string; ticks: number; inputs: string } | null;
  if (!j?.inputs) return null;
  const inputs = decodeInputs(j.inputs);
  return inputs ? { ...j, inputs } : null;
}

export interface SubmitResult {
  ok: boolean;
  ticks?: number;
  rank?: number;
  best?: number;
  improved?: boolean;
  error?: string;
}

export async function submitRun(day: string, name: string, color: string, inputs: Uint8Array): Promise<SubmitResult> {
  if (inputs.length > MAX_TICKS) return { ok: false, error: "runs over 6 minutes aren't saved." };
  const r = await fetch(BASE, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ v: rulesFor(day), day, name, color, player: playerId(), session: getSession() ?? undefined, inputs: encodeInputs(inputs) }),
  });
  const j = (await r.json().catch(() => ({}))) as SubmitResult;
  if (!r.ok) return { ok: false, error: j.error || `HTTP ${r.status}` };
  return j;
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

export interface Profile {
  player: string;
  /** Their first day on the leaderboard. */
  firstDay: string | null;
  /** Has an account. */
  member: boolean;
  name: string | null;
  color: string | null;
  podium: { firsts: number; seconds: number; thirds: number };
  days: ProfileDay[];
}

export async function fetchProfile(player: string): Promise<Profile> {
  const r = await fetch(`${BASE}?${new URLSearchParams({ profile: player })}`);
  if (!r.ok) throw new Error(`profile ${r.status}`);
  return (await r.json()) as Profile;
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

export async function fetchHall(): Promise<{ before: string; rows: HallRow[] }> {
  const r = await fetch(`${BASE}?hall=1`);
  if (!r.ok) throw new Error(`hall ${r.status}`);
  return (await r.json()) as { before: string; rows: HallRow[] };
}
