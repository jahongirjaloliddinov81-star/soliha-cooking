import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/config/env";
import { serverEnv } from "@/config/server-env";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleUpdate, type TgUpdate } from "@/server/telegram/bot";

export const dynamic = "force-dynamic";

function validSecret(req: NextRequest) {
  const got = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  const want = serverEnv.telegramWebhookSecret;
  if (!want || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

/**
 * Telegram webhook. Security:
 *  - the secret token header must match TELEGRAM_WEBHOOK_SECRET (set via setWebhook)
 *  - each update is processed once (update_id de-duplication)
 *  - staff buttons check the SENDER's linked staff role (src/server/telegram/bot.ts)
 */
export async function POST(req: NextRequest) {
  if (!validSecret(req)) return new NextResponse("forbidden", { status: 403 });
  const update = (await req.json().catch(() => null)) as TgUpdate | null;
  if (!update || typeof update.update_id !== "number") return NextResponse.json({ ok: true });

  const db = createAdminClient();
  const { data: fresh } = await db.rpc("telegram_mark_update", { p_update_id: update.update_id });
  if (fresh === false) return NextResponse.json({ ok: true }); // duplicate delivery

  const { data: business } = await db.from("businesses").select("id").eq("slug", publicEnv.businessSlug).single();
  if (!business) return NextResponse.json({ ok: true });

  try {
    await handleUpdate(db, business, update);
  } catch (e) {
    console.error("telegram webhook", (e as Error).message);
  }
  // Always 200: Telegram would otherwise retry the same update forever.
  return NextResponse.json({ ok: true });
}
