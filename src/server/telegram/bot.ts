import "server-only";
import { after } from "next/server";
import { publicEnv } from "@/config/env";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { can, type AppRole, type Capability } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatPhone } from "@/lib/utils";
import { findOrCreatePhoneUser } from "@/server/auth-session";
import { processOutbox, refreshTelegramOrderMessage } from "@/server/notify/outbox";
import { esc, orderKeyboard, reservationKeyboard, statusLabel, telegram } from "@/server/notify/telegram";
import { contactPhone, hashCode, newCode, sendCodeByBot } from "@/server/phone-login";
import uzMessages from "../../../messages/uz.json";
import ruMessages from "../../../messages/ru.json";
import {
  ensureAccount, getAccountByTgUser, linkAccount, staffRolesOf, consumeLinkToken, type TgAccount, type TgFrom,
} from "./accounts";
import { botLang, KEYBOARD_ACTIONS, T, type BotLang } from "./texts";
import { clearCake, loadCake, runCake } from "./cake-bot";
import { cakeTexts } from "./cake-flow";
import { deliveryMessage, kitchenMessage } from "./work-messages";

export type TgMessage = {
  message_id: number;
  chat: { id: number; type: string; title?: string };
  text?: string;
  from?: TgFrom;
  contact?: { phone_number: string; user_id?: number; first_name?: string };
  photo?: { file_id: string; file_size?: number; width?: number; height?: number }[];
};
export type TgCallback = { id: string; data?: string; from: TgFrom; message?: { message_id: number; chat: { id: number; type: string } } };
export type TgUpdate = { update_id: number; message?: TgMessage; callback_query?: TgCallback };

type Db = ReturnType<typeof createAdminClient>;
type Business = { id: string };

const site = () => publicEnv.siteUrl;
const httpsSite = () => site().startsWith("https://");

/** A button that opens a page of the site as a Telegram Mini App (signed in automatically). */
export function webAppButton(text: string, path: string) {
  const url = `${site()}/tg?to=${encodeURIComponent(path)}`;
  return httpsSite() ? { text, web_app: { url } } : { text, url };
}

const send = (chatId: number, text: string, extra: Record<string, unknown> = {}) =>
  telegram("sendMessage", { chat_id: chatId, parse_mode: "HTML", disable_web_page_preview: true, text, ...extra }).catch(() => undefined);

function mainKeyboard(lang: BotLang) {
  const t = T(lang);
  return {
    keyboard: [
      [{ text: t.kMenu }, { text: t.kCart }],
      [{ text: t.kCustom }, { text: t.kReserve }],
      [{ text: t.kCafe }, { text: t.kOrders }],
      [{ text: t.kPromos }, { text: t.kProfile }],
      [{ text: t.kAddress }, { text: t.kContact }],
      [{ text: t.kLang }, { text: t.kHelp }],
    ],
    resize_keyboard: true,
    is_persistent: true,
  };
}

const langKeyboard = { inline_keyboard: [[{ text: "🇺🇿 O'zbekcha", callback_data: "lang:uz" }, { text: "🇷🇺 Русский", callback_data: "lang:ru" }]] };

const statusText = (lang: BotLang, s: string) =>
  ((lang === "ru" ? ruMessages : uzMessages).orderStatus as Record<string, string>)[s] ?? s;

// =============================================================================
// Entry point
// =============================================================================
export async function handleUpdate(db: Db, business: Business, update: TgUpdate) {
  if (update.message) return handleMessage(db, business, update.message);
  if (update.callback_query) return handleCallback(db, business, update.callback_query);
}

async function handleMessage(db: Db, business: Business, msg: TgMessage) {
  const text = (msg.text ?? "").trim();
  const isPrivate = msg.chat.type === "private";

  // Groups: only the one-time "connect this group" deep link is handled.
  if (!isPrivate) {
    const m = /^\/start(?:@\w+)?\s+G([\w-]{16,64})$/.exec(text);
    if (m) await connectGroup(db, business, msg, m[1]);
    return;
  }
  if (!msg.from) return;

  // Website phone login (code request) and contact sharing
  if (/^\/start L[\w-]{10,}$/.test(text)) return handlePhoneLogin(db, msg);
  if (msg.contact) {
    const pendingLogin = await db
      .from("phone_login_requests")
      .select("id")
      .eq("chat_id", msg.chat.id)
      .is("used_at", null)
      .is("code_hash", null)
      .gt("expires_at", new Date().toISOString())
      .limit(1)
      .maybeSingle();
    if (pendingLogin.data) return handlePhoneLogin(db, msg);
    // Phone step of the custom-cake conversation (only the sender's own contact counts)
    if (msg.contact.user_id === msg.from.id) {
      const acc = await ensureAccount(business.id, msg.from, msg.chat.id, botLang(msg.from.language_code));
      if (acc && (await runCake(db, business, acc, msg.chat.id, mainKeyboard(acc.language), { kind: "contact", phone: msg.contact.phone_number, name: msg.contact.first_name }))) {
        return linkByContact(business, msg, { quiet: true });
      }
    }
    return linkByContact(business, msg);
  }

  const account = await ensureAccount(business.id, msg.from, msg.chat.id, botLang(msg.from.language_code));
  if (!account) return;
  const lang = account.language;
  const t = T(lang);

  const start = /^\/start(?:\s+(\S+))?$/.exec(text);
  if (start) {
    const param = start[1] ?? "";
    if (param.startsWith("C")) return linkCustomerToken(business, msg, account, param.slice(1));
    if (param.startsWith("S")) return linkStaffToken(db, business, msg, account, param.slice(1));
    await send(msg.chat.id, t.welcome, { reply_markup: { inline_keyboard: [[webAppButton(t.openApp, "/")]] } });
    // First visit: let them pick a language; otherwise show the menu straight away.
    if (!account.user_id && !param) await send(msg.chat.id, t.chooseLang, { reply_markup: langKeyboard });
    await send(msg.chat.id, t.menuHint, { reply_markup: mainKeyboard(lang) });
    return;
  }

  const command = text.startsWith("/") ? text.slice(1).split(/[\s@]/)[0].toLowerCase() : KEYBOARD_ACTIONS[text];

  // Custom-cake conversation in progress: free text and photos belong to it;
  // any menu command leaves it.
  if (text === cakeTexts(lang).cancel || command === "cancel") {
    if (await runCake(db, business, account, msg.chat.id, mainKeyboard(account.language), { kind: "choice", value: "x" })) return;
  }
  if (command && command !== "customcake") {
    await clearCake(db, business, account.tg_user_id);
  } else if (!command) {
    const photo = msg.photo?.at(-1);
    const input = photo ? { kind: "photo" as const, fileId: photo.file_id, size: photo.file_size ?? 0 } : text ? { kind: "text" as const, text } : null;
    if (input && (await runCake(db, business, account, msg.chat.id, mainKeyboard(account.language), input))) return;
  }

  switch (command) {
    case "menu": return showMenu(db, business, msg.chat.id, lang);
    case "cart": return send(msg.chat.id, t.cartText, { reply_markup: { inline_keyboard: [[webAppButton(t.openCart, "/cart")]] } });
    case "customcake":
      // Order right here in the chat, or open the full form (with more options) in the Mini App
      if (await loadCake(db, business, account.tg_user_id)) await clearCake(db, business, account.tg_user_id);
      return send(msg.chat.id, t.customText, {
        reply_markup: { inline_keyboard: [[{ text: t.customInChat, callback_data: "cc:start" }], [webAppButton(t.openCustom, "/custom-cake")]] },
      });
    case "cafe": return send(msg.chat.id, t.cafeText, { reply_markup: { inline_keyboard: [[webAppButton(t.openCafe, "/cafe-menu")]] } });
    case "reservation": return send(msg.chat.id, t.reserveText, { reply_markup: { inline_keyboard: [[webAppButton(t.openReserve, "/reservation")]] } });
    case "orders": return showOrders(db, business, account);
    case "promos": return showPromotions(db, business, msg.chat.id, lang);
    case "address": return showAddress(db, business, msg.chat.id, lang);
    case "contact": return showContact(db, business, msg.chat.id, lang);
    case "profile": return showProfile(db, account);
    case "language": return send(msg.chat.id, t.chooseLang, { reply_markup: langKeyboard });
    case "help": return send(msg.chat.id, t.help, { reply_markup: mainKeyboard(lang) });
    case "admin": case "dashboard": case "neworders": case "kitchen": case "statistics":
      return adminCommand(db, business, account, command);
    default: return send(msg.chat.id, t.unknown, { reply_markup: mainKeyboard(lang) });
  }
}

// =============================================================================
// Customer screens
// =============================================================================
async function showMenu(db: Db, business: Business, chatId: number, lang: BotLang) {
  const t = T(lang);
  const { data: cats } = await db
    .from("categories")
    .select("slug, name")
    .eq("business_id", business.id)
    .eq("is_active", true)
    .eq("show_in_shop", true)
    .order("sort_order")
    .limit(20);
  const rows = [[webAppButton(`🎂 ${t.allProducts}`, "/menu")]];
  const list = (cats ?? []).map((c) => webAppButton(tr(c.name as I18nText, lang), `/menu?category=${c.slug}`));
  for (let i = 0; i < list.length; i += 2) rows.push(list.slice(i, i + 2));
  await send(chatId, t.menuText, { reply_markup: { inline_keyboard: rows } });
}

async function showOrders(db: Db, business: Business, account: TgAccount) {
  const t = T(account.language);
  if (!account.user_id) return askToLink(account);
  const { data: orders } = await db
    .from("orders")
    .select("order_number, status, total, created_at, tracking_token, fulfillment")
    .eq("business_id", business.id)
    .eq("user_id", account.user_id)
    .order("created_at", { ascending: false })
    .limit(5);
  if (!orders?.length) {
    return send(account.chat_id, t.noOrders, { reply_markup: { inline_keyboard: [[webAppButton(t.openMenu, "/menu")]] } });
  }
  const fmt = new Intl.DateTimeFormat(account.language === "ru" ? "ru-RU" : "uz-Latn-UZ", { timeZone: "Asia/Tashkent", dateStyle: "short", timeStyle: "short" });
  const lines = orders.map(
    (o) => `<b>#${esc(o.order_number)}</b> · ${esc(fmt.format(new Date(o.created_at)))}\n${esc(statusText(account.language, o.status))} · ${esc(formatMoney(o.total, account.language))}`,
  );
  await send(account.chat_id, `${t.ordersTitle}\n\n${lines.join("\n\n")}`, {
    reply_markup: { inline_keyboard: orders.map((o) => [webAppButton(`📄 #${o.order_number}`, `/order/${o.tracking_token}`)]) },
  });
}

async function showPromotions(db: Db, business: Business, chatId: number, lang: BotLang) {
  const t = T(lang);
  const now = new Date().toISOString();
  const { data } = await db
    .from("promotions")
    .select("title, subtitle, link_url, starts_at, ends_at")
    .eq("business_id", business.id)
    .eq("is_active", true)
    .eq("is_demo", false)
    .or(`starts_at.is.null,starts_at.lte.${now}`)
    .or(`ends_at.is.null,ends_at.gt.${now}`)
    .order("sort_order")
    .limit(5);
  if (!data?.length) return send(chatId, t.noPromos);
  const body = data.map((p) => `• <b>${esc(tr(p.title as I18nText, lang))}</b>${p.subtitle ? `\n${esc(tr(p.subtitle as I18nText, lang))}` : ""}`).join("\n\n");
  const buttons = data.filter((p) => p.link_url?.startsWith("/")).map((p) => [webAppButton(tr(p.title as I18nText, lang).slice(0, 40), p.link_url!)]);
  await send(chatId, `${t.promosTitle}\n\n${body}`, buttons.length ? { reply_markup: { inline_keyboard: buttons } } : {});
}

async function settingsOf(db: Db, business: Business) {
  const { data } = await db
    .from("business_settings")
    .select("address, phones, latitude, longitude, map_url, telegram_admin_username, telegram_channel_url, instagram_url, working_hours")
    .eq("business_id", business.id)
    .single();
  return data;
}

async function showAddress(db: Db, business: Business, chatId: number, lang: BotLang) {
  const s = await settingsOf(db, business);
  if (!s) return;
  const t = T(lang);
  if (s.latitude && s.longitude) {
    await telegram("sendLocation", { chat_id: chatId, latitude: Number(s.latitude), longitude: Number(s.longitude) }).catch(() => undefined);
  }
  await send(chatId, `${t.addressTitle}\n\n${esc(tr(s.address as I18nText, lang))}`, s.map_url ? { reply_markup: { inline_keyboard: [[{ text: "🗺 Google Maps", url: s.map_url }]] } } : {});
}

async function showContact(db: Db, business: Business, chatId: number, lang: BotLang) {
  const s = await settingsOf(db, business);
  if (!s) return;
  const t = T(lang);
  const lines = [
    ...(s.phones as string[]).map((p) => `☎️ ${esc(formatPhone(p))}`),
    s.telegram_admin_username ? `💬 @${esc(s.telegram_admin_username)}` : null,
    Object.keys(s.working_hours ?? {}).length ? null : `🕘 ${t.hoursNotSet}`,
  ].filter(Boolean);
  const buttons = [
    s.telegram_admin_username ? [{ text: "💬 Telegram", url: `https://t.me/${s.telegram_admin_username}` }] : null,
    s.telegram_channel_url ? [{ text: "📢 Kanal / Канал", url: s.telegram_channel_url }] : null,
    s.instagram_url ? [{ text: "📸 Instagram", url: s.instagram_url }] : null,
  ].filter(Boolean);
  await send(chatId, `${t.contactTitle}\n\n${lines.join("\n")}`, { reply_markup: { inline_keyboard: buttons } });
}

async function showProfile(db: Db, account: TgAccount, editMessageId?: number) {
  const t = T(account.language);
  if (!account.user_id) return askToLink(account);
  const { data: p } = await db.from("profiles").select("full_name, username, phone").eq("id", account.user_id).maybeSingle();
  const text = [
    t.profileTitle,
    "",
    p?.full_name ? `👤 ${esc(p.full_name)}${p.username ? ` (@${esc(p.username)})` : ""}` : null,
    p?.phone ? `📱 ${esc(formatPhone(p.phone))}` : null,
    "",
    `🔔 ${t.notifOrders}: ${account.notify_orders ? t.on : t.off}`,
    `🎁 ${t.notifMarketing}: ${account.notify_marketing ? t.on : t.off}`,
  ].filter((l) => l !== null).join("\n");
  const reply_markup = {
    inline_keyboard: [
      [webAppButton(t.openAccount, "/account")],
      [{ text: t.toggleOrders, callback_data: "pf:orders" }],
      [{ text: t.toggleMarketing, callback_data: "pf:marketing" }],
      [{ text: t.unlink, callback_data: "pf:unlink" }],
    ],
  };
  if (editMessageId) {
    await telegram("editMessageText", { chat_id: account.chat_id, message_id: editMessageId, parse_mode: "HTML", text, reply_markup }).catch(() => undefined);
  } else {
    await send(account.chat_id, text, { reply_markup });
  }
}

function askToLink(account: TgAccount) {
  const t = T(account.language);
  return send(account.chat_id, t.needLink, {
    reply_markup: { keyboard: [[{ text: t.shareContact, request_contact: true }]], resize_keyboard: true, one_time_keyboard: true },
  });
}

// =============================================================================
// Linking (verified phone, website token, staff token, group token)
// =============================================================================
async function linkByContact(business: Business, msg: TgMessage, opts: { quiet?: boolean } = {}) {
  const from = msg.from!;
  const lang = botLang(from.language_code);
  const account = await ensureAccount(business.id, from, msg.chat.id, lang);
  const t = T(account?.language ?? lang);
  // Telegram guarantees a contact's number only when it is the sender's own contact.
  if (!msg.contact || msg.contact.user_id !== from.id) return send(msg.chat.id, t.ownContactOnly);
  const phone = contactPhone(msg.contact.phone_number);
  if (!phone) return send(msg.chat.id, t.ownContactOnly);
  const user = await findOrCreatePhoneUser(phone, account?.language ?? lang);
  if (!user) return;
  await createAdminClient().from("telegram_phone_links").upsert({ phone, chat_id: msg.chat.id, tg_user_id: from.id, linked_at: new Date().toISOString() }, { onConflict: "phone" });
  await linkAccount(business.id, from, msg.chat.id, user.userId);
  if (!opts.quiet) await send(msg.chat.id, t.linked, { reply_markup: mainKeyboard(account?.language ?? lang) });
}

async function linkCustomerToken(business: Business, msg: TgMessage, account: TgAccount, token: string) {
  const t = T(account.language);
  const row = await consumeLinkToken(business.id, "customer", token);
  if (!row?.user_id) return send(msg.chat.id, t.linkExpired, { reply_markup: mainKeyboard(account.language) });
  await linkAccount(business.id, msg.from!, msg.chat.id, row.user_id);
  await send(msg.chat.id, t.linked, { reply_markup: mainKeyboard(account.language) });
}

async function linkStaffToken(db: Db, business: Business, msg: TgMessage, account: TgAccount, token: string) {
  const t = T(account.language);
  const row = await consumeLinkToken(business.id, "staff", token);
  const roles = await staffRolesOf(business.id, row?.user_id ?? null);
  if (!row?.user_id || !roles.length) return send(msg.chat.id, t.linkExpired);
  await linkAccount(business.id, msg.from!, msg.chat.id, row.user_id);
  const { data: profile } = await db.from("profiles").select("full_name").eq("id", row.user_id).maybeSingle();
  const events = roles.some((r) => can([r], "orders.manage"))
    ? ["order.received", "order.cancelled", "custom_cake.received", "custom_cake.accepted", "custom_cake.cancelled", "reservation.received", "contact.message"]
    : roles.includes("kitchen") ? ["kitchen.order"] : [];
  // Couriers get their deliveries personally (through their linked account), not as a work chat.
  if (events.length) await db.from("telegram_admin_chats").upsert(
    {
      business_id: business.id, chat_id: msg.chat.id, staff_user_id: row.user_id,
      label: (profile?.full_name ?? msg.from?.first_name ?? "Xodim").slice(0, 80), events,
      can_change_status: roles.some((r) => can([r], "orders.manage") || can([r], "kitchen.updateStatus")), is_active: true,
    },
    { onConflict: "business_id,chat_id" },
  );
  await telegram("setMyCommands", {
    scope: { type: "chat", chat_id: msg.chat.id },
    language_code: "",
    commands: [
      { command: "admin", description: "Boshqaruv / Управление" },
      { command: "neworders", description: "Yangi buyurtmalar / Новые заказы" },
      { command: "dashboard", description: "Bugun / Сегодня" },
      { command: "start", description: "Bosh menyu / Главное меню" },
    ],
  }).catch(() => undefined);
  await send(msg.chat.id, t.linkedStaff, { reply_markup: mainKeyboard(account.language) });
}

async function connectGroup(db: Db, business: Business, msg: TgMessage, token: string) {
  const row = await consumeLinkToken(business.id, "group", token);
  if (!row?.created_by) return send(msg.chat.id, T("uz").linkExpired);
  const roles = await staffRolesOf(business.id, row.created_by);
  if (!can(roles, "notifications.manage")) return send(msg.chat.id, T("uz").linkExpired);
  await db.from("telegram_admin_chats").upsert(
    { business_id: business.id, chat_id: msg.chat.id, label: (msg.chat.title ?? "Guruh").slice(0, 80), is_active: true, can_change_status: true },
    { onConflict: "business_id,chat_id" },
  );
  await send(msg.chat.id, `${T("uz").linkedGroup}\n${T("ru").linkedGroup}`);
}

// =============================================================================
// Staff in Telegram
// =============================================================================
async function adminCommand(db: Db, business: Business, account: TgAccount, command: string) {
  const t = T(account.language);
  const roles = await staffRolesOf(business.id, account.user_id);
  if (!roles.length) return send(account.chat_id, t.notStaff);
  const managesOrders = can(roles, "orders.manage");

  if (command === "neworders" && managesOrders) {
    const { data } = await db
      .from("orders")
      .select("id, order_number, customer_name, total, status, created_at")
      .eq("business_id", business.id)
      .in("status", ["received", "pending_confirmation"])
      .order("created_at")
      .limit(5);
    if (!data?.length) return send(account.chat_id, t.noNewOrders);
    for (const o of data) {
      await send(account.chat_id, `🆕 <b>#${esc(o.order_number)}</b>\n${esc(o.customer_name)} · ${esc(formatMoney(o.total, "uz"))}`, {
        reply_markup: orderKeyboard(o.id, o.status),
      });
    }
    return;
  }

  if ((command === "dashboard" || command === "statistics") && managesOrders) {
    // Midnight in Tashkent (UTC+5, no daylight saving)
    const DAY = 86_400_000, TZ = 5 * 3_600_000;
    const since = new Date(Math.floor((Date.now() + TZ) / DAY) * DAY - TZ).toISOString();
    const [{ data: today }, { count: pending }, { count: cakes }, { count: reservations }] = await Promise.all([
      db.from("orders").select("total, status").eq("business_id", business.id).gte("created_at", since),
      db.from("orders").select("id", { count: "exact", head: true }).eq("business_id", business.id).in("status", ["received", "pending_confirmation"]),
      db.from("custom_cake_requests").select("id", { count: "exact", head: true }).eq("business_id", business.id).in("status", ["new", "under_review", "waiting_customer"]),
      db.from("reservations").select("id", { count: "exact", head: true }).eq("business_id", business.id).eq("status", "pending"),
    ]);
    const valid = (today ?? []).filter((o) => o.status !== "cancelled");
    const revenue = valid.reduce((s, o) => s + Number(o.total), 0);
    return send(
      account.chat_id,
      `📊 <b>${account.language === "ru" ? "Сегодня" : "Bugun"}</b>\n\n🧾 ${valid.length} · ${esc(formatMoney(revenue, account.language))}\n🆕 ${pending ?? 0}\n🎂 ${cakes ?? 0}\n📅 ${reservations ?? 0}`,
      { reply_markup: { inline_keyboard: [[webAppButton(t.openAdmin, "/admin")]] } },
    );
  }

  const buttons = [
    can(roles, "dashboard.view") ? [webAppButton(t.openAdmin, "/admin")] : null,
    managesOrders ? [webAppButton(account.language === "ru" ? "🎂 Заявки на торт" : "🎂 Tort so'rovlari", "/admin/custom-cakes"), webAppButton(account.language === "ru" ? "📅 Брони" : "📅 Bandlovlar", "/admin/reservations")] : null,
    can(roles, "kitchen.view") ? [webAppButton(t.openKitchen, "/kitchen")] : null,
    can(roles, "delivery.myOrders") ? [webAppButton(t.openCourier, "/courier")] : null,
    managesOrders ? [{ text: t.newOrders, callback_data: "adm:new" }, { text: t.dashboard, callback_data: "adm:dash" }] : null,
  ].filter(Boolean);
  await send(account.chat_id, t.adminTitle, { reply_markup: { inline_keyboard: buttons } });
}

/**
 * Who may press an order/reservation button:
 *  - a linked staff member whose role allows the action (any chat or group), or
 *  - a private chat an administrator authorised in Admin → Notifications (the sender is the chat).
 */
async function authorisedFor(db: Db, business: Business, cq: TgCallback, capability: Capability) {
  const chatId = cq.message!.chat.id;
  const { data: chat } = await db
    .from("telegram_admin_chats")
    .select("can_change_status, is_active, staff_user_id")
    .eq("business_id", business.id)
    .eq("chat_id", chatId)
    .maybeSingle();
  if (!chat?.is_active || !chat.can_change_status) return false;
  const account = await getAccountByTgUser(business.id, cq.from.id);
  const roles: AppRole[] = await staffRolesOf(business.id, account?.user_id ?? null);
  if (roles.length) return can(roles, capability);
  // Legacy: a private chat added by an administrator, without a linked staff account.
  return cq.message!.chat.type === "private" && !chat.staff_user_id && chatId === cq.from.id;
}

const ORDER_ACTIONS: Record<string, Capability> = { confirmed: "orders.manage", cancelled: "orders.manage", preparing: "kitchen.updateStatus", ready: "kitchen.updateStatus", picked_up: "orders.manage" };
const RES_ACTIONS = new Set(["confirmed", "rejected"]);

async function handleCallback(db: Db, business: Business, cq: TgCallback) {
  if (!cq.data || !cq.message) return;
  const answer = (text: string, alert = false) =>
    telegram("answerCallbackQuery", { callback_query_id: cq.id, text, show_alert: alert }).catch(() => undefined);
  const [kind, action, id] = cq.data.split(":");

  // ---- customer: language, profile settings
  if (kind === "lang" && (action === "uz" || action === "ru")) {
    const account = await ensureAccount(business.id, cq.from, cq.message.chat.id, action);
    if (account) await db.from("telegram_accounts").update({ language: action }).eq("id", account.id);
    await answer(T(action).langSaved);
    await send(cq.message.chat.id, T(action).menuHint, { reply_markup: mainKeyboard(action) });
    return;
  }
  if (kind === "pf") {
    const account = await getAccountByTgUser(business.id, cq.from.id);
    if (!account || cq.message.chat.id !== account.chat_id) return answer("—");
    const t = T(account.language);
    if (action === "orders") account.notify_orders = !account.notify_orders;
    if (action === "marketing") account.notify_marketing = !account.notify_marketing;
    if (action === "unlink") {
      await db.from("telegram_accounts").update({ user_id: null, linked_at: null }).eq("id", account.id);
      await answer(t.saved);
      return send(account.chat_id, t.unlinked);
    }
    await db.from("telegram_accounts").update({ notify_orders: account.notify_orders, notify_marketing: account.notify_marketing }).eq("id", account.id);
    await answer(t.saved);
    return showProfile(db, account, cq.message.message_id);
  }
  if (kind === "cc") {
    const account = await getAccountByTgUser(business.id, cq.from.id);
    if (!account || cq.message.chat.id !== account.chat_id) return answer("—");
    await answer("✓");
    // drop the buttons of the answered question so old buttons can't be pressed twice
    telegram("editMessageReplyMarkup", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => undefined);
    if (action === "start") return void (await runCake(db, business, account, cq.message.chat.id, mainKeyboard(account.language), "start"));
    const handled = await runCake(db, business, account, cq.message.chat.id, mainKeyboard(account.language), { kind: "choice", value: cq.data.slice(3) });
    if (!handled) await send(cq.message.chat.id, T(account.language).cakeExpired);
    return;
  }
  if (kind === "adm") {
    const account = await getAccountByTgUser(business.id, cq.from.id);
    await answer("…");
    if (account) await adminCommand(db, business, { ...account, chat_id: cq.message.chat.id }, action === "new" ? "neworders" : "dashboard");
    return;
  }

  // ---- kitchen ticket buttons (privacy-safe message is re-rendered, never the admin one)
  if (kind === "k" && id && ["accept", "preparing", "ready"].includes(action)) {
    if (!(await authorisedFor(db, business, cq, "kitchen.updateStatus"))) return answer("⛔ Ruxsat yo'q / Нет доступа", true);
    const { data: ticket } = await db.from("kitchen_tickets").select("order_id, business_id, status").eq("order_id", id).maybeSingle();
    if (!ticket || ticket.business_id !== business.id) return answer("?", true);
    try {
      if (action === "accept") {
        const account = await getAccountByTgUser(business.id, cq.from.id);
        await db.from("kitchen_tickets").update({ accepted_by: account?.user_id ?? null, accepted_at: new Date().toISOString() }).eq("order_id", id).is("accepted_at", null);
        await answer("✔ Qabul qilindi");
      } else {
        const expected = action === "preparing" ? "confirmed" : "preparing";
        if (ticket.status !== expected) throw new Error("ALREADY_HANDLED");
        const { error } = await db.rpc("set_order_status", { p_order_id: id, p_status: action, p_note: `Telegram (oshxona): ${cq.from.first_name ?? cq.from.id}`, p_channel: "telegram" });
        if (error) throw new Error(error.message);
        await answer(`✔ ${statusLabel(action)}`);
        after(() => processOutbox({ limit: 10 }));
      }
      const msg = await kitchenMessage(id);
      if (msg) await telegram("editMessageText", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, parse_mode: "HTML", ...msg }).catch(() => undefined);
    } catch (e) {
      await answer((e as Error).message.includes("ALREADY_HANDLED") ? "Allaqachon o'zgartirilgan" : "Xatolik: holat o'zgarmadi", true);
    }
    return;
  }

  // ---- courier buttons: only the courier assigned to this order, from their own chat
  if (kind === "d" && id) return courierAction(db, business, cq, action, id, answer);

  // ---- staff: order / reservation buttons
  const capability = kind === "o" ? ORDER_ACTIONS[action] : kind === "r" && RES_ACTIONS.has(action) ? "reservations.manage" : null;
  if (!capability || !id) return answer("?");
  if (!(await authorisedFor(db, business, cq, capability))) return answer("⛔ Ruxsat yo'q / Нет доступа", true);

  try {
    if (kind === "o") {
      const { data: order } = await db.from("orders").select("id, business_id").eq("id", id).maybeSingle();
      if (!order || order.business_id !== business.id) throw new Error("NOT_FOUND");
      const { error } = await db.rpc("set_order_status", {
        p_order_id: id, p_status: action, p_note: `Telegram: ${cq.from.first_name ?? cq.from.id}`, p_channel: "telegram",
      });
      if (error) throw new Error(error.message);
      await answer(`✔ ${statusLabel(action)}`);
      await refreshTelegramOrderMessage(cq.message.chat.id, cq.message.message_id, id);
    } else {
      const { data: r, error } = await db
        .from("reservations")
        .update({ status: action })
        .eq("id", id)
        .eq("business_id", business.id)
        .eq("status", "pending")
        .select("id, reservation_number, status")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!r) throw new Error("ALREADY_HANDLED");
      await answer(action === "confirmed" ? "✔ Tasdiqlandi" : "✔ Rad etildi");
      await telegram("editMessageReplyMarkup", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: reservationKeyboard(r.id, r.status) }).catch(() => undefined);
    }
    after(() => processOutbox({ limit: 10 }));
  } catch (e) {
    const m = (e as Error).message;
    await answer(m.includes("closed") ? "Buyurtma allaqachon yopilgan" : m.includes("ALREADY_HANDLED") ? "Allaqachon ko'rib chiqilgan" : "Xatolik: holat o'zgarmadi", true);
  }
}

const COURIER_NEXT: Record<string, string> = { handed_to_courier: "ready", on_the_way: "handed_to_courier", delivered: "on_the_way" };

async function courierAction(db: Db, business: Business, cq: TgCallback, action: string, orderId: string, answer: (t: string, alert?: boolean) => Promise<unknown>) {
  const account = await getAccountByTgUser(business.id, cq.from.id);
  const roles = await staffRolesOf(business.id, account?.user_id ?? null);
  if (!account?.user_id || !roles.includes("delivery") || cq.message!.chat.id !== account.chat_id) return answer("⛔ Ruxsat yo'q / Нет доступа", true);
  const { data: a } = await db.from("delivery_assignments").select("courier_id").eq("order_id", orderId).maybeSingle();
  if (!a || a.courier_id !== account.user_id) return answer("⛔ Bu buyurtma sizga biriktirilmagan", true);
  const { data: order } = await db.from("orders").select("order_number, status, business_id").eq("id", orderId).maybeSingle();
  if (!order || order.business_id !== business.id) return answer("?", true);

  if (action === "problem") {
    const { data: chats } = await db.from("telegram_admin_chats").select("chat_id").eq("business_id", business.id).eq("is_active", true).contains("events", ["order.received"]);
    const { data: me } = await db.from("profiles").select("full_name").eq("id", account.user_id).maybeSingle();
    for (const c of chats ?? []) {
      await send(Number(c.chat_id), `⚠️ <b>Kuryer muammo bildirdi</b>\n\nBuyurtma: #${esc(order.order_number)}\nKuryer: ${esc(me?.full_name ?? cq.from.first_name ?? "—")}\n\nKuryer bilan bog'laning.`, {
        reply_markup: { inline_keyboard: [[{ text: "📄 Buyurtmani ko'rish", url: `${site()}/admin/orders/${orderId}` }]] },
      });
    }
    return answer("Administratorga xabar berildi. Iltimos, unga qo'ng'iroq qiling.", true);
  }

  const from = COURIER_NEXT[action];
  if (!from) return answer("?", true);
  if (order.status !== from) return answer(order.status === "preparing" || order.status === "confirmed" ? "Buyurtma hali tayyor emas" : "Allaqachon o'zgartirilgan", true);
  const { error } = await db.rpc("set_order_status", { p_order_id: orderId, p_status: action, p_note: `Telegram (kuryer): ${cq.from.first_name ?? cq.from.id}`, p_channel: "telegram" });
  if (error) return answer("Xatolik: holat o'zgarmadi", true);
  await answer(`✔ ${statusLabel(action)}`);
  after(() => processOutbox({ limit: 10 }));
  const msg = await deliveryMessage(orderId);
  if (msg) await telegram("editMessageText", { chat_id: cq.message!.chat.id, message_id: cq.message!.message_id, parse_mode: "HTML", ...msg }).catch(() => undefined);
}

// =============================================================================
// Website phone login through the bot
//  "/start L<token>" → ask for the person's own contact → send the code.
// =============================================================================
async function handlePhoneLogin(db: Db, msg: TgMessage) {
  const chatId = msg.chat.id;
  const say = (text: string, extra: Record<string, unknown> = {}) => send(chatId, text, extra);
  const now = new Date().toISOString();

  if (!msg.contact) {
    const token = (msg.text ?? "").trim().slice("/start L".length);
    const { data: req } = await db.from("phone_login_requests").select("id, phone").eq("token", token).is("used_at", null).gt("expires_at", now).maybeSingle();
    if (!req) return say("⌛ Havola eskirgan. Saytda qaytadan raqamingizni kiriting.\nСсылка устарела. Введите номер на сайте ещё раз.");
    await db.from("phone_login_requests").update({ chat_id: chatId }).eq("id", req.id);
    const { data: link } = await db.from("telegram_phone_links").select("chat_id").eq("phone", req.phone).maybeSingle();
    if (link && Number(link.chat_id) === chatId) {
      const code = newCode();
      await db.from("phone_login_requests").update({ code_hash: hashCode(req.id, code), code_sent_at: now }).eq("id", req.id);
      await sendCodeByBot(chatId, code, req.phone).catch(() => undefined);
      return;
    }
    return say(
      "👋 <b>SOLIHA COOKING</b>\n\nKirish uchun pastdagi tugmani bosib, telefon raqamingizni yuboring.\nЧтобы войти, нажмите кнопку ниже и отправьте свой номер телефона.",
      { reply_markup: { keyboard: [[{ text: "📱 Raqamni yuborish / Отправить номер", request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } },
    );
  }

  if (!msg.from || msg.contact.user_id !== msg.from.id) {
    return say("⛔ Faqat o'zingizning raqamingizni yuboring (tugma orqali).\nОтправьте свой собственный номер (кнопкой).");
  }
  const phone = contactPhone(msg.contact.phone_number);
  const { data: req } = await db
    .from("phone_login_requests")
    .select("id, phone")
    .eq("chat_id", chatId)
    .is("used_at", null)
    .is("code_hash", null)
    .gt("expires_at", now)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!req) return say("Saytda raqamingizni kiriting va «Telegram» tugmasini bosing.\nВведите номер на сайте и нажмите кнопку «Telegram».", { reply_markup: { remove_keyboard: true } });
  if (!phone || phone !== req.phone) {
    return say("❗ Bu Telegram hisobining raqami saytda kiritilgan raqamga mos emas.\nНомер этого аккаунта Telegram не совпадает с номером, введённым на сайте.", { reply_markup: { remove_keyboard: true } });
  }
  await db.from("telegram_phone_links").upsert({ phone, chat_id: chatId, tg_user_id: msg.from.id, linked_at: now }, { onConflict: "phone" });
  const code = newCode();
  await db.from("phone_login_requests").update({ code_hash: hashCode(req.id, code), code_sent_at: now }).eq("id", req.id);
  await sendCodeByBot(chatId, code, phone).catch(() => undefined);
}
