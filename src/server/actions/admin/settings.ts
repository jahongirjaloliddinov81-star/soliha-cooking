"use server";

import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { publicEnv } from "@/config/env";
import { serverEnv } from "@/config/server-env";
import { staffEmail, USERNAME_RE } from "@/lib/auth/identity";
import { fail } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeUzPhone } from "@/lib/utils";
import { adminAction, bool, i18n, int, must, str } from "@/server/admin/form";
import { processOutbox } from "@/server/notify/outbox";
import { telegram } from "@/server/notify/telegram";
import { createLinkToken } from "@/server/telegram/accounts";

const uuid = z.uuid();
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

// ---------------------------------------------------------------- business settings
export async function saveSettings(form: FormData) {
  const phones = String(form.get("phones") ?? "")
    .split(/[\n,]/)
    .map((p) => normalizeUzPhone(p))
    .filter((p): p is string => !!p)
    .slice(0, 5);
  const hours: Record<string, { open: string; close: string } | { closed: true }> = {};
  for (const d of DAYS) {
    if (bool(form, `wh_${d}_closed`)) hours[d] = { closed: true };
    else {
      const open = str(form, `wh_${d}_open`, 5);
      const close = str(form, `wh_${d}_close`, 5);
      if (open && close) hours[d] = { open, close };
    }
  }
  const lat = Number(form.get("latitude"));
  const lng = Number(form.get("longitude"));
  const tax = Number(form.get("tax_rate_percent") ?? 0);
  return adminAction("settings.manage", async ({ db, businessId, roles }) => {
    const name = str(form, "business_name", 120);
    if (name && roles.includes("super_admin")) must(await db.from("businesses").update({ name }).eq("id", businessId));
    must(await db.from("business_settings").update({
      logo_url: str(form, "logo_url", 500),
      tagline: i18n(form, "tagline", 120),
      established_year: int(form, "established_year"),
      address: i18n(form, "address", 300),
      phones,
      email: str(form, "email", 254),
      instagram_url: str(form, "instagram_url", 300),
      telegram_channel_url: str(form, "telegram_channel_url", 300),
      telegram_admin_username: str(form, "telegram_admin_username", 64)?.replace(/^@/, "") ?? null,
      map_url: str(form, "map_url", 1000),
      latitude: Number.isFinite(lat) && form.get("latitude") ? lat : null,
      longitude: Number.isFinite(lng) && form.get("longitude") ? lng : null,
      working_hours: hours,
      payment_cash_enabled: bool(form, "payment_cash_enabled"),
      payment_card_on_delivery_enabled: bool(form, "payment_card_on_delivery_enabled"),
      // Online payment requires a real provider integration — kept off here.
      tax_rate_percent: Number.isFinite(tax) ? Math.min(100, Math.max(0, tax)) : 0,
      prices_include_tax: bool(form, "prices_include_tax"),
      reservations_enabled: bool(form, "reservations_enabled"),
      table_selection_enabled: bool(form, "table_selection_enabled"),
      reservation_slot_minutes: [15, 30, 60].includes(int(form, "reservation_slot_minutes") ?? 30) ? int(form, "reservation_slot_minutes") ?? 30 : 30,
      reservation_default_duration_minutes: int(form, "reservation_default_duration_minutes") ?? 120,
      reservation_max_guests: int(form, "reservation_max_guests") ?? 20,
      custom_cakes_enabled: bool(form, "custom_cakes_enabled"),
      custom_cake_min_lead_hours: int(form, "custom_cake_min_lead_hours") ?? 24,
      kitchen_urgent_minutes: int(form, "kitchen_urgent_minutes") ?? 60,
      google_analytics_id: str(form, "google_analytics_id", 40),
    }).eq("business_id", businessId));
  }, ["/[locale]", "/[locale]/admin"]);
}

export async function saveContentBlock(key: string, form: FormData) {
  if (!/^[a-z0-9_.-]{2,80}$/.test(key)) return fail("VALIDATION");
  const value = i18n(form, "value", 10000);
  return adminAction("content.manage", async ({ db, businessId }) => {
    if (!value) must(await db.from("content_blocks").delete().eq("business_id", businessId).eq("key", key));
    else must(await db.from("content_blocks").upsert({ business_id: businessId, key, value }, { onConflict: "business_id,key" }));
  }, ["/[locale]", "/[locale]/admin"]);
}

export async function purgeDemoData() {
  return adminAction<Record<string, number>>("settings.manage", async ({ db, businessId }) => {
    return must(await db.rpc("purge_demo_data", { p_business: businessId })) as Record<string, number>;
  }, ["/[locale]", "/[locale]/admin"]);
}

// ---------------------------------------------------------------- notifications / Telegram
/** Edit a connected chat (name, events, buttons, active). Chats are added only through one-time Telegram links — no chat IDs are typed. */
export async function saveTelegramChat(id: string, form: FormData) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  const events = form.getAll("events").map(String).filter((e) => /^[a-z_]+\.[a-z_]+$/.test(e));
  return adminAction("notifications.manage", async ({ db }) => {
    must(await db.from("telegram_admin_chats").update({ label: str(form, "label", 80), events, can_change_status: bool(form, "can_change_status"), is_active: bool(form, "is_active") }).eq("id", id));
  });
}

/** One-time link that adds the bot to a Telegram group and connects it (30 minutes). */
export async function createGroupLink() {
  return adminAction<{ url: string }>("notifications.manage", async ({ businessId, userId }) => {
    const url = await createLinkToken(businessId, "group", null, userId);
    if (!url) throw new Error("TELEGRAM_NOT_CONFIGURED");
    return { url };
  }, []);
}

export async function deleteTelegramChat(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("notifications.manage", async ({ db }) => void must(await db.from("telegram_admin_chats").delete().eq("id", id)));
}

export async function setNotificationToggles(form: FormData) {
  return adminAction("notifications.manage", async ({ db, businessId }) => {
    must(await db.from("business_settings").update({ telegram_notifications_enabled: bool(form, "telegram_notifications_enabled"), sms_notifications_enabled: bool(form, "sms_notifications_enabled") }).eq("business_id", businessId));
  });
}

/** Register the webhook, the bot's command list and its menu button (opens the Mini App). */
export async function connectTelegramWebhook() {
  return adminAction<{ url: string }>("notifications.manage", async () => {
    if (!serverEnv.telegramBotToken || !serverEnv.telegramWebhookSecret) throw new Error("TELEGRAM_NOT_CONFIGURED");
    const url = `${publicEnv.siteUrl}/api/telegram/webhook`;
    await telegram("setWebhook", { url, secret_token: serverEnv.telegramWebhookSecret, allowed_updates: ["message", "callback_query"], drop_pending_updates: true });
    const commands = (ru: boolean) => [
      { command: "start", description: ru ? "Главное меню" : "Bosh menyu" },
      { command: "menu", description: ru ? "Меню и продукты" : "Menyu va mahsulotlar" },
      { command: "orders", description: ru ? "Мои заказы" : "Buyurtmalarim" },
      { command: "customcake", description: ru ? "Торт на заказ" : "Maxsus tort" },
      { command: "reservation", description: ru ? "Бронь стола" : "Stol band qilish" },
      { command: "profile", description: ru ? "Профиль и уведомления" : "Profil va xabarlar" },
      { command: "language", description: ru ? "Сменить язык" : "Tilni o'zgartirish" },
      { command: "contact", description: ru ? "Контакты" : "Aloqa" },
      { command: "help", description: ru ? "Помощь" : "Yordam" },
    ];
    await telegram("setMyCommands", { commands: commands(false) });
    await telegram("setMyCommands", { commands: commands(true), language_code: "ru" });
    if (publicEnv.siteUrl.startsWith("https://")) {
      await telegram("setChatMenuButton", { menu_button: { type: "web_app", text: "SOLIHA", web_app: { url: `${publicEnv.siteUrl}/tg` } } });
    }
    return { url };
  });
}

export async function telegramStatus() {
  return adminAction<{ configured: boolean; bot?: string; webhook?: string; pending?: number; lastError?: string }>("notifications.manage", async () => {
    if (!serverEnv.telegramBotToken) return { configured: false };
    const me = await telegram<{ username: string }>("getMe", {});
    const info = await telegram<{ url: string; pending_update_count: number; last_error_message?: string }>("getWebhookInfo", {});
    return { configured: true, bot: me.username, webhook: info.url, pending: info.pending_update_count, lastError: info.last_error_message };
  });
}

export async function sendTelegramTest(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("notifications.manage", async ({ db }) => {
    const chat = must(await db.from("telegram_admin_chats").select("chat_id").eq("id", id).single());
    await telegram("sendMessage", { chat_id: chat.chat_id, text: "✅ SOLIHA COOKING: test xabari. Bildirishnomalar ishlayapti." });
  }, []);
}

export async function processOutboxNow() {
  return adminAction<{ sent: number; failed: number; skipped: number }>("notifications.manage", async () => processOutbox({ limit: 50 }));
}

export async function retryOutboxItem(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("notifications.manage", async ({ businessId }) => {
    // reset with the service role (staff can read the log, not edit it directly)
    must(await createAdminClient().from("notification_outbox").update({ status: "pending", next_attempt_at: new Date().toISOString(), attempts: 0, last_error: null }).eq("id", id).eq("business_id", businessId));
    await processOutbox({ limit: 10 });
  });
}

export async function saveTemplate(event: string, form: FormData) {
  if (!/^[a-z_]+\.[a-z_]+$/.test(event)) return fail("VALIDATION");
  const body = String(form.get("body") ?? "").trim().slice(0, 4000);
  return adminAction("notifications.manage", async ({ db, businessId }) => {
    if (!body) must(await db.from("notification_templates").delete().eq("business_id", businessId).eq("event", event).eq("channel", "telegram").eq("locale", "uz"));
    else must(await db.from("notification_templates").upsert({ business_id: businessId, event, channel: "telegram", locale: "uz", body, is_active: bool(form, "is_active") }, { onConflict: "business_id,event,channel,locale" }));
  });
}

// ---------------------------------------------------------------- staff
const ROLE_LEVEL = { super_admin: 3, admin: 2, order_manager: 1, kitchen: 1, delivery: 1 } as const;
type Role = keyof typeof ROLE_LEVEL;
const canGrant = (mine: string[], target: Role) => mine.includes("super_admin") || (mine.includes("admin") && ROLE_LEVEL[target] < 2);

const staffSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  username: z.string().trim().toLowerCase().regex(USERNAME_RE),
  password: z.string().min(8).max(200),
  role: z.enum(["super_admin", "admin", "order_manager", "kitchen", "delivery"]),
  phone: z.string().optional(),
});

/** Admin creates a worker account: login (username) + password + role. */
export async function createStaff(form: FormData) {
  const parsed = staffSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("VALIDATION", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  const v = parsed.data;
  const phone = v.phone ? normalizeUzPhone(v.phone) : null;
  return adminAction("staff.manage", async ({ businessId, roles }) => {
    if (!canGrant(roles, v.role)) throw new Error("FORBIDDEN");
    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email: staffEmail(v.username),
      password: v.password,
      email_confirm: true,
      user_metadata: { full_name: v.full_name, phone, locale: "uz" },
    });
    if (error || !data.user) throw new Error(/already|exists|registered/i.test(error?.message ?? "") ? "VALIDATION" : (error?.message ?? "GENERIC"));
    // Role rows are written with the service role AFTER our own permission check above.
    const { error: e2 } = await admin.from("staff_members").insert({ business_id: businessId, user_id: data.user.id, role: v.role, display_name: v.full_name, phone });
    if (e2) {
      await admin.auth.admin.deleteUser(data.user.id);
      throw new Error(e2.message);
    }
  });
}

export async function updateStaff(memberId: string, form: FormData) {
  const role = String(form.get("role")) as Role;
  if (!uuid.safeParse(memberId).success || !(role in ROLE_LEVEL)) return fail("VALIDATION");
  return adminAction("staff.manage", async ({ businessId, roles, userId }) => {
    const admin = createAdminClient();
    const m = must(await admin.from("staff_members").select("user_id, role").eq("id", memberId).eq("business_id", businessId).single());
    if (m.user_id === userId && role !== m.role) throw new Error("FORBIDDEN"); // can't change own role
    if (!canGrant(roles, m.role as Role) || !canGrant(roles, role)) throw new Error("FORBIDDEN");
    const active = bool(form, "is_active");
    if (m.user_id === userId && !active) throw new Error("FORBIDDEN"); // can't lock yourself out
    must(await admin.from("staff_members").update({ role, is_active: active, display_name: str(form, "display_name", 120), phone: normalizeUzPhone(String(form.get("phone") ?? "")) }).eq("id", memberId));
    if (!active) await admin.auth.admin.signOut(m.user_id).catch(() => undefined);
  });
}

export async function resetStaffPassword(memberId: string) {
  if (!uuid.safeParse(memberId).success) return fail("VALIDATION");
  return adminAction<{ password: string }>("staff.manage", async ({ businessId, roles }) => {
    const admin = createAdminClient();
    const m = must(await admin.from("staff_members").select("user_id, role").eq("id", memberId).eq("business_id", businessId).single());
    if (!canGrant(roles, m.role as Role)) throw new Error("FORBIDDEN");
    const password = randomBytes(9).toString("base64url");
    const { error } = await admin.auth.admin.updateUserById(m.user_id, { password });
    if (error) throw new Error(error.message);
    return { password }; // shown once to the admin, never stored
  });
}

// ---------------------------------------------------------------- Telegram broadcast (marketing)
/**
 * Send a promotion to every customer who connected Telegram AND switched "Aksiya xabarlari" on.
 * Goes through the outbox (retries, blocked bots skipped, never twice to the same person).
 */
export async function sendTelegramBroadcast(form: FormData) {
  const uz = String(form.get("text_uz") ?? "").trim().slice(0, 1500);
  const ru = String(form.get("text_ru") ?? "").trim().slice(0, 1500);
  const link = String(form.get("link") ?? "").trim();
  if (uz.length < 5) return fail("VALIDATION", { text_uz: "min" });
  if (link && !/^\/[\w\-/?=&%.]*$/.test(link)) return fail("VALIDATION", { link: "invalid" });
  return adminAction<{ queued: number }>("promotions.manage", async ({ businessId }) => {
    const admin = createAdminClient();
    const { data: accounts } = await admin
      .from("telegram_accounts")
      .select("id, chat_id, language")
      .eq("business_id", businessId)
      .eq("notify_marketing", true)
      .is("blocked_at", null)
      .not("user_id", "is", null);
    const id = randomBytes(6).toString("hex");
    const rows = (accounts ?? []).map((a) => ({
      business_id: businessId, event: "marketing.broadcast", channel: "telegram" as const, recipient: String(a.chat_id),
      payload: { entity: "broadcast", text: { uz, ru: ru || null }, link: link || null, locale: a.language, account: a.id },
      dedupe_key: `bc:${id}:${a.id}`,
    }));
    if (rows.length) must(await admin.from("notification_outbox").insert(rows));
    after(() => processOutbox({ limit: 50 }));
    return { queued: rows.length };
  });
}
