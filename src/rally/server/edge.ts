/**
 * Supabase edge function entry for the Pepe Rally leaderboard.
 * Built into supabase/functions/rally/index.js by `npm run build:rally-fn`.
 * gligor.xyz reaches it at /api/rally (a rewrite in vercel.json).
 */
import { Account, Deps, HallRow, handle, ProfileDay, Row, Store } from "./handler";
import { rulesFor } from "../sim/car";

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
async function rpc(fn: string, args: Record<string, unknown>) {
  const r = await rest(`rpc/${fn}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(args) });
  // Functions that return nothing answer with an empty body (204), which isn't JSON.
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}
const COLS = "player,name,color,ticks";
/** Only runs made under that day's rules. */
const V = (day: string) => `ver=eq.${rulesFor(day)}`;

async function countWhere(filter: string, table = "rally_runs", col = "player") {
  const r = await rest(`${table}?select=${col}&${filter}`, { headers: { prefer: "count=exact", range: "0-0" } });
  const range = r.headers.get("content-range") || "*/0";
  return parseInt(range.split("/")[1] || "0", 10) || 0;
}

const json = (body: unknown, extra: Record<string, string> = {}): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json", ...extra },
  body: JSON.stringify(body),
});
const ACC = "id,email,player,created_at,name";
const one = async <T>(path: string) => ((await (await rest(path)).json()) as T[])[0] ?? null;

const store: Store = {
  addLoginToken: async (hash, email, expires, codeHash) => {
    await rest("rally_login_tokens", json({ token_hash: hash, email, expires_at: expires.toISOString(), code_hash: codeHash ?? null }));
  },
  useLoginCode: async (email, codeHash) => ((await rpc("rally_use_code", { p_email: email, p_hash: codeHash })) as string | null) || null,
  loginTokensSince: (email, since) => countWhere(`email=eq.${enc(email)}&created_at=gte.${enc(since.toISOString())}`, "rally_login_tokens", "email"),
  useLoginToken: async (hash) => ((await rpc("rally_use_token", { p_hash: hash })) as string | null) || null,
  accountByEmail: (email) => one<Account>(`rally_accounts?select=${ACC}&email=eq.${enc(email)}`),
  accountByPlayer: async (player) => {
    const rows = (await rpc("rally_account_by_player", { p_player: player })) as Account[] | null;
    return rows?.[0] ?? null;
  },
  createAccount: async (email, player) =>
    ((await (await rest("rally_accounts", json({ email, player }, { prefer: "return=representation" }))).json()) as Account[])[0],
  setAccountName: async (id, name) => {
    await rest(`rally_accounts?id=eq.${enc(id)}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
  },
  addSession: async (hash, accountId) => {
    await rest("rally_sessions", json({ token_hash: hash, account_id: accountId }));
  },
  accountBySession: async (hash) => {
    const r = await one<{ account: Account | null }>(`rally_sessions?select=account:rally_accounts(${ACC})&token_hash=eq.${enc(hash)}`);
    return r?.account ?? null;
  },
  dropSession: async (hash) => {
    await rest(`rally_sessions?token_hash=eq.${enc(hash)}`, { method: "DELETE" });
  },
  mergePlayer: async (from, to) => {
    await rpc("rally_merge_player", { p_from: from, p_to: to });
  },
  firstDay: async (player) => (await one<{ day: string }>(`rally_runs?select=day&player=eq.${enc(player)}&order=day.asc&limit=1`))?.day ?? null,
  lastLook: (player) => one<{ name: string; color: string }>(`rally_runs?select=name,color&player=eq.${enc(player)}&order=improved_at.desc&limit=1`),
  top: async (day, limit) =>
    (await rest(`rally_runs?select=${COLS}&day=eq.${enc(day)}&${V(day)}&order=ticks.asc,improved_at.asc&limit=${limit}`)).json() as Promise<Row[]>,
  count: (day) => countWhere(`day=eq.${enc(day)}&${V(day)}`),
  faster: (day, ticks) => countWhere(`day=eq.${enc(day)}&${V(day)}&ticks=lt.${ticks}`),
  get: async (day, player) => {
    const rows = (await (await rest(`rally_runs?select=${COLS}&day=eq.${enc(day)}&${V(day)}&player=eq.${enc(player)}`)).json()) as Row[];
    return rows[0] ?? null;
  },
  save: async (day, row, inputs, par) => {
    await rest("rpc/rally_save", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        p_day: day,
        p_ver: rulesFor(day),
        p_player: row.player,
        p_name: row.name,
        p_color: row.color,
        p_ticks: row.ticks,
        p_inputs: inputs,
        p_par: par,
      }),
    });
  },
  ghostOf: async (day, player) => {
    const rows = (await (await rest(`rally_runs?select=${COLS},inputs&day=eq.${enc(day)}&${V(day)}&player=eq.${enc(player)}`)).json()) as (Row & {
      inputs: string;
    })[];
    return rows[0] ?? null;
  },
  profile: async (player) => {
    const rows = (await rpc("rally_profile", { p_player: player })) as ProfileDay[];
    return rows.map((r) => ({ ...r, rank: Number(r.rank), total: Number(r.total) }));
  },
  hall: async (before) => {
    const rows = (await rpc("rally_hall", { p_before: before })) as HallRow[];
    return rows.map((r) => ({ ...r, firsts: +r.firsts, seconds: +r.seconds, thirds: +r.thirds, days: +r.days }));
  },
  ghost: async (day, rank) => {
    const rows = (await (
      await rest(`rally_runs?select=${COLS},inputs&day=eq.${enc(day)}&${V(day)}&order=ticks.asc,improved_at.asc&offset=${rank - 1}&limit=1`)
    ).json()) as (Row & { inputs: string })[];
    return rows[0] ?? null;
  },
};

const RESEND_KEY = Deno.env.get("RESEND_API_KEY");
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const deps: Deps = {
  linkBase: "https://gligor.xyz",
  sendLoginEmail: RESEND_KEY
    ? async (to, link, code) => {
        // Now and then, clear out old login links.
        if (Math.random() < 0.1) rpc("rally_cleanup_tokens", {}).catch(() => {});
        const html = `<div style="font-family:system-ui,sans-serif;max-width:440px;margin:auto;padding:24px;color:#0d1b2c">
  <h1 style="font-size:22px;margin:0 0 8px">❄️ Pepe Rally</h1>
  <p>Type this code in the game to log in. No password needed.</p>
  <p style="margin:20px 0;font-size:40px;font-weight:800;letter-spacing:12px;font-family:ui-monospace,Menlo,monospace">${esc(code)}</p>
  <p style="font-size:14px">On the same device? You can also <a href="${esc(link)}" style="color:#1a6fd1;font-weight:600">tap here to log in</a>.</p>
  <p style="font-size:13px;color:#5b6b7d">The code works once and expires in 30 minutes. Didn't ask for it? Just ignore this email.</p>
</div>`;
        const r = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { authorization: `Bearer ${RESEND_KEY}`, "content-type": "application/json" },
          body: JSON.stringify({
            from: "Pepe Rally <rally@gligor.ai>",
            to: [to],
            subject: `${code} is your Pepe Rally code`,
            html,
            text: `Your Pepe Rally code: ${code}\n\nOr log in on this device: ${link}\n\nThe code works once and expires in 30 minutes. Didn't ask for it? Just ignore this email.`,
          }),
        });
        if (!r.ok) console.error("resend", r.status, await r.text());
        return r.ok;
      }
    : undefined,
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
    const r = await handle(req.method, new URL(req.url), body, store, new Date(), deps);
    return new Response(JSON.stringify(r.body), {
      status: r.status,
      headers: {
        ...CORS,
        "content-type": "application/json",
        // Profiles and boards can be cached briefly; account replies never.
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
