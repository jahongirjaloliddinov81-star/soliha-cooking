import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/config/server-env";
import { safeNext } from "@/lib/auth/identity";
import { createAdminClient } from "@/lib/supabase/admin";
import { startSessionFor } from "@/server/auth-session";
import { getBusiness } from "@/server/business";
import { rateLimit } from "@/server/request";
import { getAccountByTgUser } from "@/server/telegram/accounts";
import { verifyWebAppInitData } from "@/server/telegram/webapp";

export const dynamic = "force-dynamic";

/**
 * Telegram Mini App sign-in.
 * The init data is verified with the bot token (signature + freshness) on the server;
 * only a Telegram account already LINKED to a website profile (verified phone or
 * website token) gets a session. Nothing the browser sends is trusted otherwise.
 */
export async function POST(req: NextRequest) {
  if (!serverEnv.telegramBotToken) return NextResponse.json({ ok: false, reason: "not_configured" }, { status: 503 });
  if (!(await rateLimit("tg-webapp-auth", 60, 600))) return NextResponse.json({ ok: false, reason: "rate_limited" }, { status: 429 });
  const body = (await req.json().catch(() => null)) as { initData?: unknown; to?: unknown } | null;
  const tgUser = verifyWebAppInitData(typeof body?.initData === "string" ? body.initData : "", serverEnv.telegramBotToken);
  if (!tgUser) return NextResponse.json({ ok: false, reason: "invalid" }, { status: 401 });

  const business = await getBusiness();
  if (!business) return NextResponse.json({ ok: false, reason: "not_configured" }, { status: 503 });
  const account = await getAccountByTgUser(business.id, tgUser.id);
  const lang = account?.language ?? (tgUser.language_code?.startsWith("ru") ? "ru" : "uz");
  if (!account?.user_id) return NextResponse.json({ ok: false, reason: "not_linked", lang });

  const { data: profile } = await createAdminClient().from("profiles").select("email").eq("id", account.user_id).maybeSingle();
  if (!profile?.email || !(await startSessionFor(profile.email))) return NextResponse.json({ ok: false, reason: "session" }, { status: 500 });

  const to = safeNext(body?.to) ?? "/";
  const path = lang === "ru" && !(to === "/ru" || to.startsWith("/ru/")) ? `/ru${to === "/" ? "" : to}` : to;
  const res = NextResponse.json({ ok: true, url: path || "/" });
  // Marks this browser as the Telegram app (slimmer layout, Telegram back button).
  res.cookies.set("tg_app", "1", { path: "/", sameSite: "none", secure: true, httpOnly: false });
  return res;
}
