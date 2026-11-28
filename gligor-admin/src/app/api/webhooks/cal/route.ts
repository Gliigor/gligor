import { NextResponse, type NextRequest } from "next/server";
import { withSystem } from "@/lib/db";
import { processCalWebhook } from "@/lib/services/cal-webhook";

export const dynamic = "force-dynamic";

/**
 * Cal.com-webhook (Booking created / rescheduled / cancelled). Cal.com
 * ondertekent de body met het geheim uit CAL_WEBHOOK_SECRET (header
 * X-Cal-Signature-256). Zonder geheim of met een verkeerde handtekening:
 * 401, en er wordt niets opgeslagen.
 */
export async function POST(req: NextRequest) {
  const result = await processCalWebhook({
    rawBody: await req.text(),
    signature: req.headers.get("x-cal-signature-256"),
    secret: process.env.CAL_WEBHOOK_SECRET,
    run: withSystem,
  });
  return NextResponse.json(result.body, { status: result.status });
}
