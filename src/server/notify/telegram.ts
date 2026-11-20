import "server-only";
import { publicEnv } from "@/config/env";
import { serverEnv } from "@/config/server-env";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { formatPhone } from "@/lib/utils";

/** Official Telegram Bot API. The token never leaves the server. */
export async function telegram<T = unknown>(method: string, body: Record<string, unknown>): Promise<T> {
  if (!serverEnv.telegramBotToken) throw new Error("TELEGRAM_NOT_CONFIGURED");
  const res = await fetch(`https://api.telegram.org/bot${serverEnv.telegramBotToken}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: T; description?: string };
  if (!res.ok || !json.ok) throw new Error(`Telegram ${method} failed: ${json.description ?? res.status}`);
  return json.result as T;
}

export function isTelegramConfigured() {
  return Boolean(serverEnv.telegramBotToken);
}

export const esc = (s: string | null | undefined) =>
  (s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Replace {{placeholders}} in an admin-editable template (values are HTML-escaped). */
export function renderTemplate(template: string, vars: Record<string, string>) {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => (k in vars ? vars[k] : ""));
}

export const DEFAULT_TEMPLATES: Record<string, string> = {
  "order.received":
    "🔔 <b>YANGI BUYURTMA — SOLIHA COOKING</b>\n\nBuyurtma: <b>#{{order_number}}</b>\n\nMijoz: {{customer_name}}\nTelefon: {{customer_phone}}\n\nMahsulotlar:\n{{items}}\n\nJami: <b>{{total}}</b>\nTo'lov: {{payment}}\n\n{{fulfillment}}\n{{address}}\nVaqt: {{scheduled}}\n{{note}}\nHolat: {{status}}",
  "order.cancelled": "❌ <b>Buyurtma bekor qilindi</b>\n\n#{{order_number}} — {{customer_name}} ({{customer_phone}})\nJami: {{total}}\nSabab: {{cancel_reason}}",
  "custom_cake.received":
    "🎂 <b>YANGI MAXSUS TORT SO'ROVI</b>\n\nSo'rov: <b>#{{request_number}}</b>\nMijoz: {{customer_name}}\nTelefon: {{customer_phone}}\n\n{{spec}}\n\nKerakli vaqt: {{required_at}}\n{{fulfillment}}\nRasmlar: {{images}}\n{{instructions}}",
  "custom_cake.accepted": "✅ <b>Mijoz narxni qabul qildi</b>\n\n#{{request_number}} — {{customer_name}} ({{customer_phone}})\nNarx: {{quoted_price}}\nEndi buyurtmaga aylantiring.",
  "custom_cake.cancelled": "⚠️ <b>Mijoz narx taklifini rad etdi</b>\n\n#{{request_number}} — {{customer_name}} ({{customer_phone}})",
  "reservation.received":
    "🪑 <b>YANGI BANDLOV</b>\n\n#{{reservation_number}}\nMijoz: {{customer_name}}\nTelefon: {{customer_phone}}\nMehmonlar: {{guests}}\nVaqt: {{starts_at}}\nStol: {{table}}\n{{special_requests}}",
  "contact.message": "✉️ <b>Mijoz xabari</b>\n\n{{name}} ({{phone}})\n\n{{message}}",
  "catering.request": "🍽 <b>KEYTERING SO'ROVI</b>\n\nMijoz: {{name}}\nTelefon: {{phone}}\nTadbir: {{event_type}}\nSana: {{event_date}}\nMehmonlar: {{guests}}\n{{requirements}}",
  "job.application": "💼 <b>ISHGA ARIZA</b>\n\nNomzod: {{name}}\nTelefon: {{phone}}\nVakansiya: {{vacancy}}\n{{experience}}",
};

const tz = "Asia/Tashkent";
export const fmtDateTime = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("uz-Latn-UZ", { timeZone: tz, dateStyle: "short", timeStyle: "short" }).format(new Date(iso)) : "—";

const statusUz: Record<string, string> = {
  received: "YANGI BUYURTMA", pending_confirmation: "Tasdiqlash kutilmoqda", confirmed: "Tasdiqlandi ✅",
  preparing: "Tayyorlanmoqda 👩‍🍳", ready: "Tayyor 🎉", handed_to_courier: "Kuryerga topshirildi",
  on_the_way: "Yo'lda 🚚", delivered: "Yetkazildi", picked_up: "Olib ketildi", cancelled: "Bekor qilindi ❌",
};
export const statusLabel = (s: string) => statusUz[s] ?? s;

export type OrderForMessage = {
  id: string; order_number: string; customer_name: string; customer_phone: string; total: number;
  fulfillment: "delivery" | "pickup"; address_line: string | null; address_directions: string | null; district: string | null;
  scheduled_for: string | null; estimated_ready_at: string | null; customer_note: string | null;
  payment_method: string; status: string; cancel_reason: string | null;
  items: { product_name: I18nText; variant_name: I18nText | null; quantity: number; weight_grams: number | null; note: string | null }[];
};

const paymentUz: Record<string, string> = { cash: "Naqd", card_on_delivery: "Karta (qabul qilishda)", online: "Onlayn" };

export function orderVars(o: OrderForMessage): Record<string, string> {
  const items = o.items
    .map((i) => {
      const parts = [tr(i.product_name, "uz"), i.variant_name ? tr(i.variant_name, "uz") : null,
        !i.variant_name && i.weight_grams ? `${(i.weight_grams / 1000).toString()} kg` : null].filter(Boolean);
      return `• ${esc(parts.join(" — "))} × ${i.quantity}${i.note ? `\n   <i>${esc(i.note)}</i>` : ""}`;
    })
    .join("\n");
  return {
    order_number: esc(o.order_number),
    customer_name: esc(o.customer_name),
    customer_phone: esc(formatPhone(o.customer_phone)),
    items,
    total: esc(formatMoney(o.total, "uz")),
    payment: esc(paymentUz[o.payment_method] ?? o.payment_method),
    fulfillment: o.fulfillment === "delivery" ? "🚚 Yetkazib berish" : "🏪 Olib ketish (kafedan)",
    address: o.fulfillment === "delivery"
      ? `Manzil: ${esc([o.address_line, o.district].filter(Boolean).join(", "))}${o.address_directions ? `\nMo'ljal: ${esc(o.address_directions)}` : ""}`
      : "",
    scheduled: esc(o.scheduled_for ? fmtDateTime(o.scheduled_for) : `Imkon qadar tez (~${fmtDateTime(o.estimated_ready_at)})`),
    note: o.customer_note ? `Izoh: <i>${esc(o.customer_note)}</i>` : "",
    status: esc(statusLabel(o.status)),
    cancel_reason: esc(o.cancel_reason ?? "—"),
  };
}

export function orderKeyboard(orderId: string, status: string, fulfillment?: "delivery" | "pickup") {
  const rows: { text: string; callback_data?: string; url?: string }[][] = [
    [{ text: "📄 Buyurtmani ko'rish", url: `${publicEnv.siteUrl}/admin/orders/${orderId}` }],
  ];
  if (status === "received" || status === "pending_confirmation") {
    rows.push([
      { text: "✅ Qabul qilish", callback_data: `o:confirmed:${orderId}` },
      { text: "❌ Rad etish", callback_data: `o:cancelled:${orderId}` },
    ]);
  }
  if (status === "confirmed") rows.push([{ text: "👩‍🍳 Tayyorlanmoqda", callback_data: `o:preparing:${orderId}` }]);
  if (status === "preparing") rows.push([{ text: "🎉 Tayyor", callback_data: `o:ready:${orderId}` }]);
  // Pickup orders: close the order when the customer has collected it
  if (status === "ready" && fulfillment === "pickup") rows.push([{ text: "🛍 Mijoz olib ketdi", callback_data: `o:picked_up:${orderId}` }]);
  return { inline_keyboard: rows };
}

export function reservationKeyboard(id: string, status: string) {
  const rows: { text: string; callback_data?: string; url?: string }[][] = [
    [{ text: "📄 Ko'rish", url: `${publicEnv.siteUrl}/admin/reservations?focus=${id}` }],
  ];
  if (status === "pending") {
    rows.push([
      { text: "✅ Tasdiqlash", callback_data: `r:confirmed:${id}` },
      { text: "❌ Rad etish", callback_data: `r:rejected:${id}` },
    ]);
  }
  return { inline_keyboard: rows };
}

/** Download a file the user sent to the bot (photos for custom-cake requests). */
export async function downloadTelegramFile(fileId: string, maxBytes: number): Promise<{ bytes: Uint8Array; path: string } | null> {
  const file = await telegram<{ file_path?: string; file_size?: number }>("getFile", { file_id: fileId });
  if (!file.file_path || (file.file_size ?? 0) > maxBytes) return null;
  const res = await fetch(`https://api.telegram.org/file/bot${serverEnv.telegramBotToken}/${file.file_path}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) return null;
  const bytes = new Uint8Array(await res.arrayBuffer());
  return bytes.byteLength <= maxBytes ? { bytes, path: file.file_path } : null;
}
