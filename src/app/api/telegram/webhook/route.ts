import { timingSafeEqual } from "node:crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/config/env";
import { serverEnv } from "@/config/server-env";
import { createAdminClient } from "@/lib/supabase/admin";
import { processOutbox, refreshTelegramOrderMessage } from "@/server/notify/outbox";
import { esc, reservationKeyboard, statusLabel, telegram } from "@/server/notify/telegram";

export const dynamic = "force-dynamic";

type Update = {
  update_id: number;
  message?: { chat: { id: number; type: string; title?: string }; text?: string; from?: { first_name?: string } };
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

  // Plain messages: help admins find their chat ID
  if (update.message) {
    const chatId = update.message.chat.id;
    const text = (update.message.text ?? "").trim();
    if (text.startsWith("/start") || text.startsWith("/id")) {
      const { data: known } = await db
        .from("telegram_admin_chats")
        .select("id")
        .eq("business_id", business.id)
        .eq("chat_id", chatId)
        .eq("is_active", true)
        .maybeSingle();
      await telegram("sendMessage", {
        chat_id: chatId,
        parse_mode: "HTML",
        text: known
          ? "✅ Bu chat SOLIHA COOKING bildirishnomalariga ulangan."
          : `👋 Assalomu alaykum!\n\nBu chat ID: <code>${chatId}</code>\n\nUni Admin panel → Bildirishnomalar → Telegram bo'limiga qo'shing.`,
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
