import { NextResponse, type NextRequest } from "next/server";
import { withSystem } from "@/lib/db";
import { unsubscribe } from "@/lib/services/whitepaper";

export const dynamic = "force-dynamic";

/**
 * Afmelden voor de mailinglijst met de link uit een mail (?t=...). GET toont
 * een korte bevestiging; POST is de één-klik-afmelding uit mailprogramma's
 * (List-Unsubscribe-Post). Geen login nodig: de link zelf is het geheim.
 */
async function handle(req: NextRequest): Promise<boolean> {
  const token = req.nextUrl.searchParams.get("t") ?? "";
  try {
    return await withSystem((q) => unsubscribe(q, token));
  } catch (err) {
    console.error("[afmelden]", err);
    return false;
  }
}

function page(ok: boolean): NextResponse {
  const title = ok ? "Je bent afgemeld" : "Deze link werkt niet (meer)";
  const text = ok
    ? "Je krijgt geen mails meer van de mailinglijst van Gligor.ai. Toch weer iets ontvangen, of per ongeluk afgemeld? Mail gerust naar gligor@gligor.ai."
    : "Mail naar gligor@gligor.ai, dan haal ik je met de hand van de lijst.";
  const html = `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Gligor.ai</title>
<style>body{margin:0;font-family:"DM Sans",-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;background:#f6f7f6;color:#3a3d40;display:grid;place-items:center;min-height:100vh}
main{max-width:440px;margin:24px;background:#fff;border:1px solid #e6e8e7;border-radius:16px;padding:32px}h1{margin:0 0 10px;color:#0a0a0b;font-size:22px;letter-spacing:-.02em}
p{margin:0 0 16px;line-height:1.55}a{color:#0e8f50;font-weight:600}</style></head>
<body><main><h1>${title}</h1><p>${text}</p><p><a href="https://gligor.ai">Naar gligor.ai</a></p></main></body></html>`;
  return new NextResponse(html, { status: ok ? 200 : 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

export async function GET(req: NextRequest) {
  return page(await handle(req));
}

export async function POST(req: NextRequest) {
  const ok = await handle(req);
  return NextResponse.json({ ok }, { status: ok ? 200 : 404 });
}
