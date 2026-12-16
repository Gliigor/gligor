import { NextResponse, type NextRequest } from "next/server";
import { withSystem } from "@/lib/db";
import { hashIp } from "@/lib/domain/leads";
import { parseWhitepaperForm } from "@/lib/domain/whitepaper";
import { allowFormHit } from "@/lib/services/leads";
import { requestWhitepaper } from "@/lib/services/whitepaper";
import { siteUrl } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Whitepaperformulier van gligor.ai. Werkt met fetch (JSON, CORS) én als gewoon
 * formulier zonder JavaScript (doorsturen naar de bedankpagina). Zelfde
 * spambescherming als het contactformulier: honeypot en een limiet per IP.
 */
const MAX_PER_HOUR = 5;

function allowedOrigins(): string[] {
  return (process.env.LEAD_ALLOWED_ORIGINS ?? "https://gligor.ai,https://www.gligor.ai")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
}

function cors(req: NextRequest): Record<string, string> {
  const origin = req.headers.get("origin");
  if (!origin || !allowedOrigins().includes(origin)) return {};
  return { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" };
}

export function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req) });
}

export async function POST(req: NextRequest) {
  const isJson = (req.headers.get("content-type") ?? "").includes("application/json");
  const headers = cors(req);
  const origin = req.headers.get("origin");
  if (origin && !headers["Access-Control-Allow-Origin"]) return NextResponse.json({ error: "niet toegestaan" }, { status: 403 });

  let raw: Record<string, unknown>;
  try {
    raw = isJson ? await req.json() : Object.fromEntries(await req.formData());
  } catch {
    return NextResponse.json({ error: "Ongeldig formulier." }, { status: 400, headers });
  }

  const site = allowedOrigins()[0] ?? "https://gligor.ai";
  const back = (status: "verzonden" | "fout", message?: string) => {
    if (isJson) {
      return status === "verzonden"
        ? NextResponse.json({ ok: true }, { headers })
        : NextResponse.json({ error: message }, { status: 400, headers });
    }
    return NextResponse.redirect(status === "verzonden" ? `${site}/whitepaper/bedankt` : `${site}/whitepaper`, 303);
  };

  const parsed = parseWhitepaperForm(raw);
  // Spam krijgt hetzelfde antwoord als een echte aanvraag, zodat bots niets leren.
  if (parsed.kind === "spam") return back("verzonden");
  if (parsed.kind === "invalid") return back("fout", parsed.error);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "onbekend";
  const ipHash = hashIp(ip, process.env.FORM_SECRET ?? process.env.CRON_SECRET ?? "gligor-admin");
  try {
    const ok = await withSystem(async (q) => {
      if (!(await allowFormHit(q, "whitepaper", ipHash, MAX_PER_HOUR, 60))) return false;
      await requestWhitepaper(q, parsed.data, new Date(), siteUrl());
      return true;
    });
    if (!ok) {
      return isJson
        ? NextResponse.json({ error: "Je hebt de whitepaper al een paar keer aangevraagd. Kijk even in je inbox (of je spammap)." }, { status: 429, headers })
        : back("fout");
    }
  } catch (err) {
    console.error("[whitepaper]", err);
    return NextResponse.json({ error: "Er ging iets mis. Mail me gerust direct." }, { status: 500, headers });
  }
  return back("verzonden");
}
