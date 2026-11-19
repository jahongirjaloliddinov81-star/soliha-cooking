import { timingSafeEqual } from "node:crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/config/env";
import { serverEnv } from "@/config/server-env";
import { createAdminClient } from "@/lib/supabase/admin";
import { processOutbox, refreshTelegramOrderMessage } from "@/server/notify/outbox";
import { esc, reservationKeyboard, statusLabel, telegram } from "@/server/notify/telegram";
import { contactPhone, hashCode, newCode, sendCodeByBot } from "@/server/phone-login";

export const dynamic = "force-dynamic";

type Update = {
  update_id: number;
  message?: {
    chat: { id: number; type: string; title?: string };
    text?: string;
    from?: { id: number; first_name?: string };
    contact?: { phone_number: string; user_id?: number };
  };
  callback_query?: { id: string; data?: string; from: { id: number; first_name?: string }; message?: { message_id: number; chat: { id: number } } };
};

function validSecret(req: NextRequest) {
  const got = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  const want = serverEnv.telegramWebhookSecret;
  if (!want || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

const ORDER_ACTIONS = new Set(["confirmed", "cancelled", "preparing", "ready"]);
const RES_ACTIONS = new Set(["confirmed", "rejected"]);

/**
 * Telegram webhook. Security:
 *  - the secret token header must match TELEGRAM_WEBHOOK_SECRET (set via setWebhook)
 *  - each update is processed once (update_id de-duplication)
 *  - buttons only work from chats an admin added in Admin → Notifications
 */
export async function POST(req: NextRequest) {
  if (!validSecret(req)) return new NextResponse("forbidden", { status: 403 });
  const update = (await req.json().catch(() => null)) as Update | null;
  if (!update || typeof update.update_id !== "number") return NextResponse.json({ ok: true });

  const db = createAdminClient();
  const { data: fresh } = await db.rpc("telegram_mark_update", { p_update_id: update.update_id });
  if (fresh === false) return NextResponse.json({ ok: true }); // duplicate delivery

  const { data: business } = await db.from("businesses").select("id").eq("slug", publicEnv.businessSlug).single();
  if (!business) return NextResponse.json({ ok: true });

  // Plain messages: customer phone login, or help admins find their chat ID
  if (update.message) {
    const chatId = update.message.chat.id;
    const text = (update.message.text ?? "").trim();
    if (update.message.chat.type === "private" && (update.message.contact || /^\/start L[\w-]{10,}$/.test(text))) {
      await handlePhoneLogin(db, update.message);
      return NextResponse.json({ ok: true });
    }
    if (text.startsWith("/start") || text.startsWith("/id")) {
      const { data: known } = await db
        .from("telegram_admin_chats")
        .select("id")
        .eq("business_id", business.id)
        .eq("chat_id", chatId)
        .eq("is_active", true)
        .maybeSingle();
      const site = publicEnv.siteUrl;
      const canLink = site.startsWith("https://");
      await telegram("sendMessage", {
        chat_id: chatId,
        parse_mode: "HTML",
        text: known
          ? "✅ Bu chat SOLIHA COOKING bildirishnomalariga ulangan."
          : [
              "👋 Assalomu alaykum! SOLIHA COOKING botiga xush kelibsiz.",
              "👋 Здравствуйте! Добро пожаловать в бот SOLIHA COOKING.",
              "",
              "🔐 Saytga kirish yoki ro'yxatdan o'tish: saytda telefon raqamingizni kiriting — tasdiqlash kodi shu botga keladi.",
              "🔐 Вход или регистрация: введите номер телефона на сайте — код придёт в этот бот.",
              "",
              `<i>Chat ID: <code>${chatId}</code> (admin uchun)</i>`,
            ].join("\n"),
        ...(canLink && !known && update.message.chat.type === "private"
          ? { reply_markup: { inline_keyboard: [[{ text: "🔐 Kirish / Вход", url: `${site}/login` }], [{ text: "🎂 Menyu / Меню", url: `${site}/menu` }]] } }
          : {}),
      }).catch(() => undefined);
    }
    return NextResponse.json({ ok: true });
  }

  const cq = update.callback_query;
  if (!cq?.data || !cq.message) return NextResponse.json({ ok: true });
  const chatId = cq.message.chat.id;
  const answer = (text: string, alert = false) =>
    telegram("answerCallbackQuery", { callback_query_id: cq.id, text, show_alert: alert }).catch(() => undefined);

  const { data: chat } = await db
    .from("telegram_admin_chats")
    .select("id, can_change_status, is_active")
    .eq("business_id", business.id)
    .eq("chat_id", chatId)
    .maybeSingle();
  if (!chat?.is_active || !chat.can_change_status) {
    await answer("⛔ Bu chatga ruxsat berilmagan", true);
    return NextResponse.json({ ok: true });
  }

  const [kind, action, id] = cq.data.split(":");
  try {
    if (kind === "o" && ORDER_ACTIONS.has(action) && id) {
      const { data: order } = await db.from("orders").select("id, business_id").eq("id", id).maybeSingle();
      if (!order || order.business_id !== business.id) throw new Error("NOT_FOUND");
      const { error } = await db.rpc("set_order_status", {
        p_order_id: id,
        p_status: action,
        p_note: `Telegram: ${cq.from.first_name ?? cq.from.id}`,
        p_channel: "telegram",
      });
      if (error) throw new Error(error.message);
      await answer(`✔ ${statusLabel(action)}`);
      await refreshTelegramOrderMessage(chatId, cq.message.message_id, id);
      after(() => processOutbox({ limit: 10 }));
    } else if (kind === "r" && RES_ACTIONS.has(action) && id) {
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
      await telegram("editMessageReplyMarkup", {
        chat_id: chatId,
        message_id: cq.message.message_id,
        reply_markup: reservationKeyboard(r.id, r.status),
      }).catch(() => undefined);
      await telegram("sendMessage", {
        chat_id: chatId,
        parse_mode: "HTML",
        text: `#${esc(r.reservation_number)}: ${action === "confirmed" ? "tasdiqlandi ✅" : "rad etildi ❌"}`,
      }).catch(() => undefined);
      after(() => processOutbox({ limit: 10 }));
    } else {
      await answer("?");
    }
  } catch (e) {
    const msg = (e as Error).message;
    await answer(
      msg.includes("closed") ? "Buyurtma allaqachon yopilgan" : msg.includes("ALREADY_HANDLED") ? "Allaqachon ko'rib chiqilgan" : "Xatolik: holat o'zgarmadi",
      true,
    );
  }
  return NextResponse.json({ ok: true });
}

type Db = ReturnType<typeof createAdminClient>;

/**
 * Customer phone login through the bot:
 *  "/start L<token>" → ask the person to share their contact (button)
 *  contact (their own: contact.user_id === sender) matching the number typed on the site → send the code.
 */
async function handlePhoneLogin(db: Db, msg: NonNullable<Update["message"]>) {
  const chatId = msg.chat.id;
  const say = (text: string, extra: Record<string, unknown> = {}) =>
    telegram("sendMessage", { chat_id: chatId, parse_mode: "HTML", text, ...extra }).catch(() => undefined);
  const now = new Date().toISOString();

  if (!msg.contact) {
    const token = (msg.text ?? "").trim().slice("/start L".length);
    const { data: req } = await db
      .from("phone_login_requests")
      .select("id, phone")
      .eq("token", token)
      .is("used_at", null)
      .gt("expires_at", now)
      .maybeSingle();
    if (!req) {
      await say("⌛ Havola eskirgan. Saytda qaytadan raqamingizni kiriting.\nСсылка устарела. Введите номер на сайте ещё раз.");
      return;
    }
    await db.from("phone_login_requests").update({ chat_id: chatId }).eq("id", req.id);
    // Already proven earlier for this same chat → send the code right away
    const { data: link } = await db.from("telegram_phone_links").select("chat_id").eq("phone", req.phone).maybeSingle();
    if (link && Number(link.chat_id) === chatId) {
      const code = newCode();
      await db.from("phone_login_requests").update({ code_hash: hashCode(req.id, code), code_sent_at: now }).eq("id", req.id);
      await sendCodeByBot(chatId, code, req.phone).catch(() => undefined);
      return;
    }
    await say(
      "👋 <b>SOLIHA COOKING</b>\n\nKirish uchun pastdagi tugmani bosib, telefon raqamingizni yuboring.\nЧтобы войти, нажмите кнопку ниже и отправьте свой номер телефона.",
      { reply_markup: { keyboard: [[{ text: "📱 Raqamni yuborish / Отправить номер", request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } },
    );
    return;
  }

  // Contact shared: it must be the sender's own contact
  if (!msg.from || msg.contact.user_id !== msg.from.id) {
    await say("⛔ Faqat o'zingizning raqamingizni yuboring (tugma orqali).\nОтправьте свой собственный номер (кнопкой).");
    return;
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
  if (!req) {
    await say("Saytda raqamingizni kiriting va «Telegram» tugmasini bosing.\nВведите номер на сайте и нажмите кнопку «Telegram».", { reply_markup: { remove_keyboard: true } });
    return;
  }
  if (!phone || phone !== req.phone) {
    await say("❗ Bu Telegram hisobining raqami saytda kiritilgan raqamga mos emas.\nНомер этого аккаунта Telegram не совпадает с номером, введённым на сайте.", { reply_markup: { remove_keyboard: true } });
    return;
  }
  await db.from("telegram_phone_links").upsert({ phone, chat_id: chatId, tg_user_id: msg.from.id, linked_at: now }, { onConflict: "phone" });
  const code = newCode();
  await db.from("phone_login_requests").update({ code_hash: hashCode(req.id, code), code_sent_at: now }).eq("id", req.id);
  await sendCodeByBot(chatId, code, phone).catch(() => undefined);
}
