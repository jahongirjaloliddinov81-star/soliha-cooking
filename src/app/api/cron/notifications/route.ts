import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/config/server-env";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBusiness } from "@/server/business";
import { processOutbox } from "@/server/notify/outbox";

export const dynamic = "force-dynamic";

/**
 * Retries notifications that failed earlier (e.g. Telegram was down).
 * New notifications are sent immediately after each action; this job is the
 * safety net. It also runs the daily loyalty job. Vercel Cron calls it with "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(req: NextRequest) {
  const want = `Bearer ${serverEnv.cronSecret}`;
  const got = req.headers.get("authorization") ?? "";
  if (!serverEnv.cronSecret || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) {
    return new NextResponse("unauthorized", { status: 401 });
  }
  // Daily loyalty housekeeping first (birthday bonuses, inactivity expiry) so its messages go out below.
  const business = await getBusiness();
  const loyalty = business ? (await createAdminClient().rpc("loyalty_daily", { p_business: business.id })).data : null;
  const result = await processOutbox({ limit: 50 });
  return NextResponse.json({ ok: true, ...result, loyalty });
}
