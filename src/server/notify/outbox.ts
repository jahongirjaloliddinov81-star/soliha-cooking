import "server-only";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatPhone } from "@/lib/utils";
import { deliveryMessage, kitchenMessage } from "@/server/telegram/work-messages";
import { smsProvider } from "./sms";
import {
  DEFAULT_TEMPLATES, esc, fmtDateTime, isTelegramConfigured, orderKeyboard, orderVars, renderTemplate,
  reservationKeyboard, statusLabel, telegram, type OrderForMessage,
} from "./telegram";

type OutboxRow = {
  id: string; business_id: string; event: string; channel: "telegram" | "sms" | "email" | "in_app";
  recipient: string; attempts: number;
  payload: {
    entity?: string; id?: string; buttons?: boolean; text?: string;
    // entity = "customer": a copy of an in-app notification for a linked Telegram account
    title?: I18nText; body?: I18nText | null; link?: string | null; locale?: "uz" | "ru"; account?: string;
  };
};

const CUSTOMER_EMOJI: Record<string, string> = {
  "order.received": "🧾", "order.confirmed": "✅", "order.preparing": "👩‍🍳", "order.ready": "🎉",
  "order.on_the_way": "🚚", "order.delivered": "💝", "order.picked_up": "💝", "order.cancelled": "❌",
};

/**
 * Personal message to a customer (order / reservation / custom cake update):
 * a short headline and the number only — details open with the "Batafsil" button.
 */
function buildCustomerTelegram(row: OutboxRow): { text: string; reply_markup?: unknown } | null {
  const p = row.payload;
  if (!p.title) return null;
  const lang = p.locale === "ru" ? "ru" : "uz";
  const emoji = CUSTOMER_EMOJI[row.event] ?? (row.event.startsWith("reservation") ? "📅" : row.event.startsWith("custom_cake") ? "🎂" : "🔔");
  const number = /[A-Z]{2}(?:-[A-Z])?-\d{3,}/.exec(`${p.body?.uz ?? ""} ${p.title.uz}`)?.[0];
  const text = `${emoji} <b>${esc(tr(p.title, lang))}</b>${number ? `\n#${esc(number)}` : ""}`;
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  if (!p.link?.startsWith("/") || !site) return { text: p.body ? `${text}\n\n${esc(tr(p.body, lang))}` : text };
  const label = lang === "ru" ? "📄 Подробнее" : "📄 Batafsil";
  const url = `${site}/tg?to=${encodeURIComponent(p.link)}`;
  return { text, reply_markup: { inline_keyboard: [[site.startsWith("https://") ? { text: label, web_app: { url } } : { text: label, url }]] } };
}

/** Promotion sent by an administrator to customers who opted in to marketing messages. */
function buildBroadcast(row: OutboxRow): { text: string; reply_markup?: unknown } | null {
  const p = row.payload as OutboxRow["payload"] & { text?: unknown };
  const t = p.text as I18nText | undefined;
  if (!t?.uz) return null;
  const lang = p.locale === "ru" ? "ru" : "uz";
  const text = `🎁 <b>SOLIHA COOKING</b>\n\n${esc(tr(t, lang))}`;
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  if (!p.link?.startsWith("/") || !site.startsWith("https://")) return { text };
  return { text, reply_markup: { inline_keyboard: [[{ text: lang === "ru" ? "🎂 Открыть" : "🎂 Ochish", web_app: { url: `${site}/tg?to=${encodeURIComponent(p.link)}` } }]] } };
}

async function loadTemplate(businessId: string, event: string) {
  const { data } = await createAdminClient()
    .from("notification_templates")
    .select("body, is_active")
    .eq("business_id", businessId)
    .eq("event", event)
    .eq("channel", "telegram")
    .eq("locale", "uz")
    .maybeSingle();
  if (data && !data.is_active) return null; // admin switched this message off
  return data?.body ?? DEFAULT_TEMPLATES[event] ?? null;
}

export async function loadOrderForMessage(id: string): Promise<OrderForMessage | null> {
  const { data } = await createAdminClient()
    .from("orders")
    .select("id, order_number, customer_name, customer_phone, total, fulfillment, address_line, address_directions, district, scheduled_for, estimated_ready_at, customer_note, payment_method, status, cancel_reason, items:order_items(product_name, variant_name, quantity, weight_grams, note)")
    .eq("id", id)
    .maybeSingle();
  return (data as unknown as OrderForMessage) ?? null;
}

/** Build the Telegram message (HTML + inline keyboard) for an outbox row. */
async function buildTelegram(row: OutboxRow): Promise<{ text: string; reply_markup?: unknown } | null> {
  const tpl = await loadTemplate(row.business_id, row.event);
  if (!tpl) return null;
  const db = createAdminClient();
  const id = row.payload.id!;
  switch (row.payload.entity) {
    case "order": {
      const o = await loadOrderForMessage(id);
      if (!o) return null;
      return { text: renderTemplate(tpl, orderVars(o)), reply_markup: row.payload.buttons ? orderKeyboard(o.id, o.status, o.fulfillment) : undefined };
    }
    case "custom_cake": {
      const { data: r } = await db
        .from("custom_cake_requests")
        .select("id, request_number, customer_name, customer_phone, cake_type, shape, size, weight_grams, portions, flavor, filling, cream_type, decoration_style, main_colors, inscription, event_type, required_at, fulfillment, address_line, instructions, quoted_price, images:custom_cake_images(id)")
        .eq("id", id)
        .maybeSingle();
      if (!r) return null;
      const spec = [
        ["Turi", r.cake_type], ["Shakli", r.shape], ["O'lchami", r.size],
        ["Og'irligi", r.weight_grams ? `${r.weight_grams / 1000} kg` : null], ["Porsiya", r.portions],
        ["Ta'mi", r.flavor], ["Ichi", r.filling], ["Krem", r.cream_type], ["Bezak", r.decoration_style],
        ["Ranglar", r.main_colors], ["Yozuv", r.inscription ? `«${r.inscription}»` : null], ["Tadbir", r.event_type],
      ].filter(([, v]) => v != null && v !== "").map(([k, v]) => `${k}: ${esc(String(v))}`).join("\n");
      return {
        text: renderTemplate(tpl, {
          request_number: esc(r.request_number), customer_name: esc(r.customer_name), customer_phone: esc(formatPhone(r.customer_phone)),
          spec, required_at: esc(fmtDateTime(r.required_at)),
          fulfillment: r.fulfillment === "delivery" ? `🚚 Yetkazib berish: ${esc(r.address_line)}` : "🏪 Olib ketish",
          images: String((r.images as unknown[])?.length ?? 0),
          instructions: r.instructions ? `Izoh: <i>${esc(r.instructions)}</i>` : "",
          quoted_price: r.quoted_price ? esc(formatMoney(r.quoted_price, "uz")) : "—",
        }),
        reply_markup: { inline_keyboard: [[{ text: "📄 Ko'rish", url: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/admin/custom-cakes/${r.id}` }]] },
      };
    }
    case "reservation": {
      const { data: r } = await db
        .from("reservations")
        .select("id, reservation_number, customer_name, customer_phone, guests, starts_at, status, special_requests, table:cafe_tables(label)")
        .eq("id", id)
        .maybeSingle();
      if (!r) return null;
      return {
        text: renderTemplate(tpl, {
          reservation_number: esc(r.reservation_number), customer_name: esc(r.customer_name),
          customer_phone: esc(formatPhone(r.customer_phone)), guests: String(r.guests), starts_at: esc(fmtDateTime(r.starts_at)),
          table: esc((r.table as unknown as { label: string } | null)?.label ?? "—"),
          special_requests: r.special_requests ? `Izoh: <i>${esc(r.special_requests)}</i>` : "",
        }),
        reply_markup: row.payload.buttons ? reservationKeyboard(r.id, r.status) : undefined,
      };
    }
    case "catering": {
      const { data: c } = await db.from("catering_requests").select("full_name, phone, event_type, event_date, guests, requirements").eq("id", id).maybeSingle();
      if (!c) return null;
      return {
        text: renderTemplate(tpl, {
          name: esc(c.full_name), phone: esc(formatPhone(c.phone)), event_type: esc(c.event_type), event_date: esc(c.event_date),
          guests: String(c.guests), requirements: c.requirements ? `Izoh: <i>${esc(c.requirements)}</i>` : "",
        }),
        reply_markup: { inline_keyboard: [[{ text: "📄 Ko'rish", url: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/admin/catering` }]] },
      };
    }
    case "job": {
      const { data: j } = await db.from("job_applications").select("full_name, phone, experience, vacancy:vacancies(title)").eq("id", id).maybeSingle();
      if (!j) return null;
      const vac = (j.vacancy as unknown as { title: I18nText } | null)?.title;
      return {
        text: renderTemplate(tpl, {
          name: esc(j.full_name), phone: esc(formatPhone(j.phone)), vacancy: esc(vac ? tr(vac, "uz") : "Umumiy ariza"),
          experience: j.experience ? `Tajriba: <i>${esc(j.experience)}</i>` : "",
        }),
        reply_markup: { inline_keyboard: [[{ text: "📄 Ko'rish", url: `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/admin/careers` }]] },
      };
    }
    case "contact": {
      const { data: m } = await db.from("contact_messages").select("name, phone, message").eq("id", id).maybeSingle();
      if (!m) return null;
      return { text: renderTemplate(tpl, { name: esc(m.name), phone: esc(formatPhone(m.phone)), message: esc(m.message) }) };
    }
  }
  return null;
}

async function report(id: string, status: "sent" | "failed" | "skipped", error: string | null, providerId: string | null) {
  await createAdminClient().rpc("outbox_report", { p_id: id, p_status: status, p_error: error, p_provider_id: providerId });
}

/**
 * Deliver pending notifications. Safe to run concurrently (rows are claimed
 * with FOR UPDATE SKIP LOCKED). A row is marked 'sent' only after the provider
 * confirms delivery; failures are retried with exponential backoff.
 */
export async function processOutbox({ limit = 20 }: { limit?: number } = {}) {
  const db = createAdminClient();
  const { data, error } = await db.rpc("claim_outbox_batch", { p_limit: limit });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as OutboxRow[];
  const results = { sent: 0, failed: 0, skipped: 0 };

  for (const row of rows) {
    try {
      if (row.channel === "telegram") {
        if (!isTelegramConfigured()) {
          await report(row.id, "skipped", "TELEGRAM_NOT_CONFIGURED", null);
          results.skipped++;
          continue;
        }
        const entity = row.payload.entity;
        const msg =
          entity === "customer" ? buildCustomerTelegram(row)
          : entity === "kitchen" ? await kitchenMessage(row.payload.id!)
          : entity === "delivery" ? await deliveryMessage(row.payload.id!)
          : entity === "broadcast" ? buildBroadcast(row)
          : await buildTelegram(row);
        if (!msg) {
          await report(row.id, "skipped", "TEMPLATE_DISABLED_OR_ENTITY_MISSING", null);
          results.skipped++;
          continue;
        }
        const sent = await telegram<{ message_id: number }>("sendMessage", {
          chat_id: row.recipient,
          text: msg.text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
          reply_markup: msg.reply_markup,
        });
        await report(row.id, "sent", null, String(sent.message_id));
        results.sent++;
      } else if (row.channel === "sms") {
        const provider = smsProvider();
        if (!provider) {
          await report(row.id, "skipped", "SMS_NOT_CONFIGURED", null);
          results.skipped++;
          continue;
        }
        const r = await provider.send(row.recipient, row.payload.text ?? "");
        await report(row.id, "sent", null, r.id);
        results.sent++;
      } else {
        await report(row.id, "skipped", "CHANNEL_NOT_SUPPORTED", null);
        results.skipped++;
      }
    } catch (e) {
      const message = (e as Error).message;
      // The person blocked the bot or deleted the chat: stop trying and remember it.
      if (["customer", "delivery", "broadcast"].includes(row.payload.entity ?? "") && /blocked|deactivated|chat not found|Forbidden/i.test(message)) {
        if (row.payload.account) await db.from("telegram_accounts").update({ blocked_at: new Date().toISOString() }).eq("id", row.payload.account);
        await report(row.id, "skipped", `RECIPIENT_UNAVAILABLE: ${message}`.slice(0, 500), null);
        results.skipped++;
        continue;
      }
      await report(row.id, "failed", message, null);
      results.failed++;
    }
  }
  return results;
}

/** Update the Telegram message after a status change made via a button. */
export async function refreshTelegramOrderMessage(chatId: number, messageId: number, orderId: string) {
  const o = await loadOrderForMessage(orderId);
  if (!o) return;
  const tpl = DEFAULT_TEMPLATES["order.received"];
  await telegram("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text: renderTemplate(tpl, orderVars(o)),
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: orderKeyboard(o.id, o.status, o.fulfillment),
  }).catch(() => undefined); // message unchanged / too old to edit — not an error for the order
}

export { statusLabel, tr };
export type { I18nText };
