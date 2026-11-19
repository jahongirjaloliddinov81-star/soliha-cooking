"use server";

import { getLocale } from "next-intl/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/config/env";
import { redirect } from "@/i18n/navigation";
import { safeNext } from "@/lib/auth/identity";
import { staffHome, type AppRole } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeUzPhone } from "@/lib/utils";
import { findOrCreatePhoneUser, startSessionFor } from "@/server/auth-session";
import { getBusiness } from "@/server/business";
import {
  codeMatches,
  getBotUsername,
  hashCode,
  MAX_ATTEMPTS,
  newCode,
  newToken,
  sendCodeByBot,
  sendCodeByGateway,
  telegramLoginConfigured,
} from "@/server/phone-login";
import { rateLimit } from "@/server/request";

type StartResult =
  | { ok: true; requestId: string; mode: "sent" | "gateway" | "bot"; botUrl?: string }
  | { ok: false; error: "phone" | "rateLimited" | "notConfigured" | "generic" };

/** Step 1: the customer types their phone number. */
export async function startPhoneLogin(rawPhone: string): Promise<StartResult> {
  if (!isSupabaseConfigured() || !telegramLoginConfigured()) return { ok: false, error: "notConfigured" };
  const phone = normalizeUzPhone(String(rawPhone ?? ""));
  if (!phone) return { ok: false, error: "phone" };
  if (!(await rateLimit("phone-login", 5, 900, phone)) || !(await rateLimit("phone-login-ip", 20, 3600))) {
    return { ok: false, error: "rateLimited" };
  }

  const db = createAdminClient();
  const { data: req, error } = await db.from("phone_login_requests").insert({ phone, token: newToken() }).select("id, token").single();
  if (error || !req) return { ok: false, error: "generic" };

  // 1) Official Telegram Gateway (if configured)
  const gatewayCode = newCode();
  if (await sendCodeByGateway(phone, gatewayCode)) {
    await db.from("phone_login_requests").update({ code_hash: hashCode(req.id, gatewayCode), code_sent_at: new Date().toISOString() }).eq("id", req.id);
    return { ok: true, requestId: req.id, mode: "gateway" };
  }

  // 2) Our bot, when this number is already linked to a Telegram chat
  const { data: link } = await db.from("telegram_phone_links").select("chat_id").eq("phone", phone).maybeSingle();
  if (link) {
    const code = newCode();
    try {
      await sendCodeByBot(Number(link.chat_id), code, phone);
      await db
        .from("phone_login_requests")
        .update({ chat_id: link.chat_id, code_hash: hashCode(req.id, code), code_sent_at: new Date().toISOString() })
        .eq("id", req.id);
      return { ok: true, requestId: req.id, mode: "sent" };
    } catch {
      // The person blocked or deleted the bot: fall through to the first-time flow.
    }
  }

  // 3) First time: open the bot and share the contact; the bot then sends the code.
  const username = await getBotUsername();
  if (!username) return { ok: false, error: "notConfigured" };
  return { ok: true, requestId: req.id, mode: "bot", botUrl: `https://t.me/${username}?start=L${req.token}` };
}

type VerifyResult = { ok: false; error: "code" | "expired" | "tooMany" | "generic" | "rateLimited" };

/** Step 2: the customer types the 6-digit code from Telegram. Signs in (or creates the account). */
export async function verifyPhoneLogin(requestId: string, code: string, next?: string): Promise<VerifyResult | undefined> {
  if (!z.uuid().safeParse(requestId).success) return { ok: false, error: "code" };
  if (!(await rateLimit("phone-verify", 30, 3600))) return { ok: false, error: "rateLimited" };
  const db = createAdminClient();
  const { data: req } = await db.from("phone_login_requests").select("*").eq("id", requestId).maybeSingle();
  if (!req || req.used_at || new Date(req.expires_at).getTime() < Date.now()) return { ok: false, error: "expired" };
  if (req.attempts >= MAX_ATTEMPTS) return { ok: false, error: "tooMany" };
  await db.from("phone_login_requests").update({ attempts: req.attempts + 1 }).eq("id", req.id);
  if (!codeMatches(req.id, String(code ?? "").replace(/\D/g, ""), req.code_hash)) return { ok: false, error: "code" };
  // One-time use (guarded against a double submit)
  const { data: claimed } = await db.from("phone_login_requests").update({ used_at: new Date().toISOString() }).eq("id", req.id).is("used_at", null).select("id").maybeSingle();
  if (!claimed) return { ok: false, error: "expired" };

  // Accounts created by phone login use a private placeholder address; the number was proven via Telegram.
  const locale = await getLocale();
  const account = await findOrCreatePhoneUser(req.phone, locale === "ru" ? "ru" : "uz");
  if (!account) return { ok: false, error: "generic" };
  const { email } = account;

  // The code went to a Telegram chat proven to own this number: connect that Telegram to the account.
  const business = await getBusiness();
  if (req.chat_id && business) {
    const { data: tgLink } = await db.from("telegram_phone_links").select("chat_id, tg_user_id").eq("phone", req.phone).maybeSingle();
    if (tgLink && Number(tgLink.chat_id) === Number(req.chat_id)) {
      await db.rpc("link_telegram_account", {
        p_business: business.id, p_tg_user: tgLink.tg_user_id, p_chat: tgLink.chat_id, p_user: account.userId,
        p_language: locale === "ru" ? "ru" : "uz",
      });
    }
  }

  // Create the session server-side (no password involved).
  if (!(await startSessionFor(email))) return { ok: false, error: "generic" };
  const supabase = await createClient();

  const safe = safeNext(next);
  const { data: roles } = await supabase.rpc("my_staff_roles");
  const mine = ((roles ?? []) as { business_id: string; role: AppRole }[]).filter((r) => r.business_id === business?.id).map((r) => r.role);
  // Brand-new customer: choose a name and @username first.
  if (!mine.length) {
    const { data: me } = await db.from("profiles").select("onboarded_at").eq("email", email).maybeSingle();
    if (!me?.onboarded_at) redirect({ href: { pathname: "/welcome", query: safe ? { next: safe } : {} }, locale });
  }
  redirect({ href: safe ?? staffHome(mine) ?? "/account", locale });
  return undefined;
}
