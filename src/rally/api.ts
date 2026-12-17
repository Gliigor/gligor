/** Talks to the leaderboard (a server that replays every run before it counts). */
import { RULES_VERSION, encodeInputs, decodeInputs } from "./sim/car";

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

/** A random id for this browser, so your best time replaces your older ones. */
export function playerId(): string {
  try {
    let id = localStorage.getItem(LS_PLAYER);
    if (!id || !/^[a-z0-9]{16,40}$/.test(id)) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 20);
      localStorage.setItem(LS_PLAYER, id);
    }
    return id;
  } catch {
    return "anon" + Math.random().toString(36).slice(2, 18);
  }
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
  const r = await fetch(BASE, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ v: RULES_VERSION, day, name, color, player: playerId(), inputs: encodeInputs(inputs) }),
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
