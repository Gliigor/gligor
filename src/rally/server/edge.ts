/**
 * Supabase edge function entry for the Pepe Rally leaderboard.
 * Built into supabase/functions/rally/index.js by `npm run build:rally-fn`.
 * gligor.xyz reaches it at /api/rally (a rewrite in vercel.json).
 */
import { handle, Row, Store } from "./handler";
import { RULES_VERSION } from "../sim/car";

declare const Deno: {
  env: { get(k: string): string | undefined };
  serve(h: (req: Request) => Response | Promise<Response>): void;
};

const URL_BASE = Deno.env.get("SUPABASE_URL")!;
function serviceKey(): string {
  const many = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (many) {
    try {
      const v = Object.values(JSON.parse(many) as Record<string, string>)[0];
      if (v) return v;
    } catch {
      /* fall through */
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
}
const KEY = serviceKey();
const headers = (extra: Record<string, string> = {}) => ({
  apikey: KEY,
  ...(KEY.startsWith("eyJ") ? { authorization: `Bearer ${KEY}` } : {}),
  ...extra,
});

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${URL_BASE}/rest/v1/${path}`, { ...init, headers: headers(init.headers as Record<string, string>) });
  if (!r.ok) throw new Error(`db ${r.status}: ${await r.text()}`);
  return r;
}
const enc = encodeURIComponent;
const COLS = "player,name,color,ticks";
/** Only runs made under the current rules. */
const V = `ver=eq.${RULES_VERSION}`;

async function countWhere(filter: string) {
  const r = await rest(`rally_runs?select=player&${filter}`, { headers: { prefer: "count=exact", range: "0-0" } });
  const range = r.headers.get("content-range") || "*/0";
  return parseInt(range.split("/")[1] || "0", 10) || 0;
}

const store: Store = {
  top: async (day, limit) =>
    (await rest(`rally_runs?select=${COLS}&day=eq.${enc(day)}&${V}&order=ticks.asc,improved_at.asc&limit=${limit}`)).json() as Promise<Row[]>,
  count: (day) => countWhere(`day=eq.${enc(day)}&${V}`),
  faster: (day, ticks) => countWhere(`day=eq.${enc(day)}&${V}&ticks=lt.${ticks}`),
  get: async (day, player) => {
    const rows = (await (await rest(`rally_runs?select=${COLS}&day=eq.${enc(day)}&${V}&player=eq.${enc(player)}`)).json()) as Row[];
    return rows[0] ?? null;
  },
  save: async (day, row, inputs) => {
    await rest("rpc/rally_save", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ p_day: day, p_ver: RULES_VERSION, p_player: row.player, p_name: row.name, p_color: row.color, p_ticks: row.ticks, p_inputs: inputs }),
    });
  },
  ghost: async (day, rank) => {
    const rows = (await (
      await rest(`rally_runs?select=${COLS},inputs&day=eq.${enc(day)}&${V}&order=ticks.asc,improved_at.asc&offset=${rank - 1}&limit=1`)
    ).json()) as (Row & { inputs: string })[];
    return rows[0] ?? null;
  },
};

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const body = req.method === "POST" ? await req.text() : null;
    const r = await handle(req.method, new URL(req.url), body, store);
    return new Response(JSON.stringify(r.body), {
      status: r.status,
      headers: {
        ...CORS,
        "content-type": "application/json",
        "cache-control": req.method === "GET" ? "public, max-age=5" : "no-store",
      },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: "The leaderboard hit a snag, try again." }), {
      status: 500,
      headers: { ...CORS, "content-type": "application/json" },
    });
  }
});
