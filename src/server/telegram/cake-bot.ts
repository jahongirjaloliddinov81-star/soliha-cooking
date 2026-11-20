import "server-only";
import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { toBusinessError } from "@/lib/errors";
import { sniffImageType } from "@/lib/images";
import type { createAdminClient } from "@/lib/supabase/admin";
import { processOutbox } from "@/server/notify/outbox";
import { downloadTelegramFile, telegram } from "@/server/notify/telegram";
import type { TgAccount } from "./accounts";
import { cakeRequestPayload, cakeStart, cakeStep, cakeTexts, MAX_PHOTO_BYTES, type CakeEnv, type CakeInput, type CakeReply, type CakeState } from "./cake-flow";

type Db = ReturnType<typeof createAdminClient>;
type Business = { id: string };
const BUCKET = "custom-cake-references";
/** what custom_cake_images.mime_type accepts */
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

/** Active cake conversation of this Telegram user (null when none or expired). */
export async function loadCake(db: Db, business: Business, tgUser: number): Promise<CakeState | null> {
  const { data } = await db
    .from("telegram_conversations")
    .select("state, expires_at")
    .eq("business_id", business.id)
    .eq("tg_user_id", tgUser)
    .eq("flow", "cake")
    .maybeSingle();
  if (!data || new Date(data.expires_at).getTime() < Date.now()) return null;
  return data.state as CakeState;
}

async function saveCake(db: Db, business: Business, tgUser: number, state: CakeState | null) {
  if (!state) {
    await db.from("telegram_conversations").delete().eq("business_id", business.id).eq("tg_user_id", tgUser);
    return;
  }
  await db.from("telegram_conversations").upsert({
    business_id: business.id, tg_user_id: tgUser, flow: "cake", state,
    expires_at: new Date(Date.now() + 2 * 3600_000).toISOString(), updated_at: new Date().toISOString(),
  });
}

export const clearCake = (db: Db, business: Business, tgUser: number) => saveCake(db, business, tgUser, null);

async function envFor(db: Db, business: Business, account: TgAccount): Promise<CakeEnv | { disabled: true }> {
  const { data: s } = await db
    .from("business_settings")
    .select("custom_cakes_enabled, custom_cake_min_lead_hours, delivery_enabled")
    .eq("business_id", business.id)
    .single();
  if (!s?.custom_cakes_enabled) return { disabled: true };
  let known: CakeEnv["known"] = null;
  if (account.user_id) {
    const { data: p } = await db.from("profiles").select("full_name, phone").eq("id", account.user_id).maybeSingle();
    if (p?.phone) known = { name: p.full_name ?? "Telegram", phone: p.phone };
  }
  return { lang: account.language, now: new Date(), minLeadHours: s.custom_cake_min_lead_hours, deliveryEnabled: s.delivery_enabled, known };
}

function send(chatId: number, reply: CakeReply) {
  const markup = reply.buttons
    ? { inline_keyboard: reply.buttons.map((row) => row.map((b) => ({ text: b.text, callback_data: b.data }))) }
    : reply.removeKeyboard
      ? { remove_keyboard: true }
      : undefined;
  return telegram("sendMessage", { chat_id: chatId, parse_mode: "HTML", text: reply.text, ...(markup ? { reply_markup: markup } : {}) }).catch(() => undefined);
}

/**
 * Start the conversation, or feed it one input. Returns false when there is
 * no active conversation for this input (so the caller handles it normally).
 */
export async function runCake(
  db: Db, business: Business, account: TgAccount, chatId: number,
  /** the bot's main reply keyboard, restored when the conversation ends */
  menu: Record<string, unknown>,
  input: CakeInput | "start",
): Promise<boolean> {
  const env = await envFor(db, business, account);
  const t = cakeTexts(account.language);
  if ("disabled" in env) {
    await clearCake(db, business, account.tg_user_id);
    if (input === "start") await send(chatId, { text: account.language === "ru" ? "Заказы тортов временно не принимаются." : "Maxsus tort buyurtmalari vaqtincha qabul qilinmayapti." });
    return input === "start";
  }

  let result;
  if (input === "start") result = cakeStart(env);
  else {
    const state = await loadCake(db, business, account.tg_user_id);
    if (!state) return false;
    result = cakeStep(state, input, env);
  }

  // The contact keyboard needs its own label in the user's language
  if (result.reply.requestContact) {
    await saveCake(db, business, account.tg_user_id, result.state);
    await telegram("sendMessage", {
      chat_id: chatId, parse_mode: "HTML", text: result.reply.text,
      reply_markup: { keyboard: [[{ text: t.shareContact, request_contact: true }], [{ text: t.cancel }]], resize_keyboard: true, one_time_keyboard: true },
    }).catch(() => undefined);
    return true;
  }

  if (result.action === "submit" && result.state) {
    await send(chatId, result.reply);
    await submit(db, business, account, chatId, result.state, menu);
    return true;
  }
  if (result.action === "cancel") {
    await clearCake(db, business, account.tg_user_id);
    await telegram("sendMessage", { chat_id: chatId, parse_mode: "HTML", text: result.reply.text, reply_markup: menu }).catch(() => undefined);
    return true;
  }
  await saveCake(db, business, account.tg_user_id, result.state);
  await send(chatId, result.reply);
  return true;
}

/** Download the photos, create the real request (same database function as the website) and confirm. */
async function submit(db: Db, business: Business, account: TgAccount, chatId: number, state: CakeState, menu: Record<string, unknown>) {
  const ru = account.language === "ru";
  const d = state.data;
  const images: { path: string; mime: string; size: number }[] = [];
  for (const p of d.photos) {
    try {
      const file = await downloadTelegramFile(p.fileId, MAX_PHOTO_BYTES);
      const mime = file ? sniffImageType(file.bytes) : null;
      if (!file || !mime || !ALLOWED.has(mime)) continue;
      const path = `${business.id}/telegram/${randomUUID()}.${mime.split("/")[1]}`;
      const { error } = await db.storage.from(BUCKET).upload(path, file.bytes, { contentType: mime, upsert: false });
      if (!error) images.push({ path, mime, size: file.bytes.byteLength });
    } catch {
      /* a failed photo does not block the request */
    }
  }

  const { data, error } = await db.rpc("create_custom_cake_request", {
    p: cakeRequestPayload(d, { businessId: business.id, userId: account.user_id, lang: account.language, images }),
  });

  if (error) {
    const code = toBusinessError(error);
    const msg =
      code === "LEAD_TIME_TOO_SHORT" ? (ru ? "Не успеем к этому времени — выберите более позднюю дату." : "Bu vaqtga ulgurmaymiz — keyinroq sanani tanlang.")
      : code === "RATE_LIMITED" ? (ru ? "Слишком много заявок. Попробуйте позже." : "Juda ko'p so'rov. Keyinroq urinib ko'ring.")
      : ru ? "Не удалось отправить заявку. Попробуйте ещё раз или позвоните нам." : "So'rovni yuborib bo'lmadi. Qayta urinib ko'ring yoki qo'ng'iroq qiling.";
    // keep the answers so the customer can fix the date or retry
    await saveCake(db, business, account.tg_user_id, { ...state, step: "confirm" });
    await send(chatId, { text: `⚠️ ${msg}`, buttons: [[{ text: cakeTexts(account.language).restart, data: "cc:r" }, { text: cakeTexts(account.language).cancel, data: "cc:x" }]] });
    return;
  }

  await clearCake(db, business, account.tg_user_id);
  const r = data as { request_number: string; tracking_token: string };
  after(() => processOutbox({ limit: 10 }));
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const track = `/custom-cake/${r.tracking_token}`;
  await telegram("sendMessage", {
    chat_id: chatId,
    parse_mode: "HTML",
    text: ru
      ? `✅ <b>Заявка ${r.request_number} принята!</b>\n\nАдминистратор рассмотрит её и пришлёт цену сюда. Подтвердить цену можно будет одной кнопкой.`
      : `✅ <b>${r.request_number} so'rovingiz qabul qilindi!</b>\n\nAdministrator ko'rib chiqib, narxni shu yerga yuboradi. Narxni bitta tugma bilan tasdiqlaysiz.`,
    reply_markup: site.startsWith("https://")
      ? { inline_keyboard: [[{ text: ru ? "📄 Открыть заявку" : "📄 So'rovni ko'rish", web_app: { url: `${site}/tg?to=${encodeURIComponent(track)}` } }]] }
      : undefined,
  }).catch(() => undefined);
  // bring the main menu keyboard back
  await telegram("sendMessage", { chat_id: chatId, text: ru ? "Чем ещё помочь? 👇" : "Yana nima yordam bera olamiz? 👇", reply_markup: menu }).catch(() => undefined);
}
