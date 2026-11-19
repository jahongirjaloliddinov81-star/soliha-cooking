import "server-only";
import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBotUsername } from "@/server/phone-login";
import type { BotLang } from "./texts";

export type TgFrom = { id: number; first_name?: string; username?: string; language_code?: string };

export type TgAccount = {
  id: string; business_id: string; tg_user_id: number; chat_id: number; user_id: string | null;
  language: BotLang; notify_orders: boolean; notify_marketing: boolean;
};

const COLS = "id, business_id, tg_user_id, chat_id, user_id, language, notify_orders, notify_marketing";

/** The bot's record for this Telegram user (created on first contact; never linked automatically). */
export async function ensureAccount(businessId: string, from: TgFrom, chatId: number, lang: BotLang): Promise<TgAccount | null> {
  const db = createAdminClient();
  const { data: existing } = await db.from("telegram_accounts").select(COLS).eq("business_id", businessId).eq("tg_user_id", from.id).maybeSingle();
  if (existing) {
    // Private chat id equals the user id; keep it fresh and clear a previous "blocked" mark.
    if (Number(existing.chat_id) !== chatId) await db.from("telegram_accounts").update({ chat_id: chatId, blocked_at: null }).eq("id", existing.id);
    return { ...(existing as TgAccount), chat_id: chatId };
  }
  const { data } = await db
    .from("telegram_accounts")
    .insert({ business_id: businessId, tg_user_id: from.id, chat_id: chatId, username: from.username?.slice(0, 64) ?? null, first_name: from.first_name?.slice(0, 128) ?? null, language: lang })
    .select(COLS)
    .single();
  return (data as TgAccount) ?? null;
}

export async function getAccountByTgUser(businessId: string, tgUserId: number): Promise<TgAccount | null> {
  const { data } = await createAdminClient().from("telegram_accounts").select(COLS).eq("business_id", businessId).eq("tg_user_id", tgUserId).maybeSingle();
  return (data as TgAccount) ?? null;
}

export async function linkAccount(businessId: string, from: TgFrom, chatId: number, userId: string, lang?: BotLang) {
  const { error } = await createAdminClient().rpc("link_telegram_account", {
    p_business: businessId, p_tg_user: from.id, p_chat: chatId, p_user: userId,
    p_username: from.username ?? null, p_first_name: from.first_name ?? null, p_language: lang ?? null,
  });
  return !error;
}

/** Staff roles (active) of a website user in this business. */
export async function staffRolesOf(businessId: string, userId: string | null) {
  if (!userId) return [];
  const { data } = await createAdminClient().from("staff_members").select("role").eq("business_id", businessId).eq("user_id", userId).eq("is_active", true);
  return (data ?? []).map((r) => r.role as import("@/lib/auth/permissions").AppRole);
}

export type LinkPurpose = "customer" | "staff" | "group";
const PREFIX: Record<LinkPurpose, string> = { customer: "C", staff: "S", group: "G" };

/** One-time deep link (30 min). Groups use ?startgroup= so Telegram offers "add to group". */
export async function createLinkToken(businessId: string, purpose: LinkPurpose, userId: string | null, createdBy: string | null) {
  const username = await getBotUsername();
  if (!username) return null;
  const token = randomBytes(18).toString("base64url");
  const { error } = await createAdminClient().from("telegram_link_tokens").insert({ token, business_id: businessId, purpose, user_id: userId, created_by: createdBy });
  if (error) return null;
  const param = `${PREFIX[purpose]}${token}`;
  return purpose === "group" ? `https://t.me/${username}?startgroup=${param}` : `https://t.me/${username}?start=${param}`;
}

/** Consume a token exactly once. */
export async function consumeLinkToken(businessId: string, purpose: LinkPurpose, token: string) {
  const { data } = await createAdminClient()
    .from("telegram_link_tokens")
    .update({ used_at: new Date().toISOString() })
    .eq("token", token)
    .eq("business_id", businessId)
    .eq("purpose", purpose)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .select("user_id, created_by")
    .maybeSingle();
  return data;
}
