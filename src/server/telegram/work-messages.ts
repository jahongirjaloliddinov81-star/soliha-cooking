import "server-only";
import { publicEnv } from "@/config/env";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatPhone } from "@/lib/utils";
import { esc, fmtDateTime, statusLabel } from "@/server/notify/telegram";

type Button = { text: string; callback_data?: string; url?: string };
type Msg = { text: string; reply_markup: { inline_keyboard: Button[][] } };

const kitchenUrl = () => `${publicEnv.siteUrl}/kitchen`;
const courierUrl = () => `${publicEnv.siteUrl}/courier`;

type TicketItem = { name: I18nText; variant: I18nText | null; weight_grams: number | null; quantity: number; note: string | null };

function itemLines(items: TicketItem[]) {
  return items
    .map((i) => {
      const parts = [tr(i.name, "uz"), i.variant ? tr(i.variant, "uz") : null, !i.variant && i.weight_grams ? `${i.weight_grams / 1000} kg` : null].filter(Boolean);
      return `• ${esc(parts.join(", "))} × ${i.quantity}${i.note ? `\n   <i>${esc(i.note)}</i>` : ""}`;
    })
    .join("\n");
}

/**
 * Kitchen ticket — built only from kitchen_tickets (the privacy projection):
 * no phone, no address, no money.
 */
export async function kitchenMessage(orderId: string): Promise<Msg | null> {
  const { data: k } = await createAdminClient()
    .from("kitchen_tickets")
    .select("order_id, order_number, fulfillment, status, items, customer_note, kitchen_note, is_custom_cake, due_at, accepted_at")
    .eq("order_id", orderId)
    .maybeSingle();
  if (!k) return null;
  const text = [
    `🆕 <b>OSHXONA — #${esc(k.order_number)}</b>${k.is_custom_cake ? " 🎂 maxsus tort" : ""}`,
    "",
    itemLines((k.items ?? []) as TicketItem[]),
    "",
    `⏰ Kerak: <b>${esc(fmtDateTime(k.due_at))}</b>`,
    k.fulfillment === "delivery" ? "🚚 Yetkazib berish" : "🏪 Olib ketish",
    k.customer_note ? `📝 <i>${esc(k.customer_note)}</i>` : null,
    k.kitchen_note ? `👩‍🍳 <i>${esc(k.kitchen_note)}</i>` : null,
    "",
    `Holat: ${esc(statusLabel(k.status))}${k.accepted_at ? " · qabul qilingan ✅" : ""}`,
  ].filter((l) => l !== null).join("\n");

  const rows: Button[][] = [];
  if (k.status === "confirmed") {
    rows.push([
      ...(k.accepted_at ? [] : [{ text: "✋ Qabul qildim", callback_data: `k:accept:${k.order_id}` }]),
      { text: "👩‍🍳 Tayyorlashni boshlash", callback_data: `k:preparing:${k.order_id}` },
    ]);
  }
  if (k.status === "preparing") rows.push([{ text: "🎉 Tayyor", callback_data: `k:ready:${k.order_id}` }]);
  rows.push([{ text: "📋 Oshxona paneli", url: kitchenUrl() }]);
  return { text, reply_markup: { inline_keyboard: rows } };
}

const paymentUz: Record<string, string> = { cash: "naqd", card_on_delivery: "karta (terminal)", online: "onlayn" };

/** Delivery card for the assigned courier: what they need to deliver and collect. */
export async function deliveryMessage(orderId: string): Promise<Msg | null> {
  const db = createAdminClient();
  const { data: o } = await db
    .from("orders")
    .select("id, order_number, customer_name, customer_phone, address_line, address_directions, district, latitude, longitude, total, payment_method, payment_status, status, scheduled_for, estimated_ready_at, items:order_items(product_name, variant_name, weight_grams, quantity, note)")
    .eq("id", orderId)
    .maybeSingle();
  if (!o) return null;
  const items = ((o.items ?? []) as { product_name: I18nText; variant_name: I18nText | null; weight_grams: number | null; quantity: number; note: string | null }[])
    .map((i) => ({ name: i.product_name, variant: i.variant_name, weight_grams: i.weight_grams, quantity: i.quantity, note: i.note }));
  const collect = o.payment_status === "paid" ? "✅ To'langan" : `💵 Olish kerak: <b>${esc(formatMoney(o.total, "uz"))}</b> (${esc(paymentUz[o.payment_method] ?? o.payment_method)})`;
  const text = [
    `🚚 <b>YETKAZISH — #${esc(o.order_number)}</b>`,
    "",
    `👤 ${esc(o.customer_name)}`,
    `📞 ${esc(formatPhone(o.customer_phone))}`,
    `📍 ${esc([o.address_line, o.district].filter(Boolean).join(", "))}`,
    o.address_directions ? `🧭 <i>${esc(o.address_directions)}</i>` : null,
    "",
    itemLines(items),
    "",
    `⏰ ${esc(fmtDateTime(o.scheduled_for ?? o.estimated_ready_at))}`,
    collect,
    "",
    `Holat: ${esc(statusLabel(o.status))}`,
  ].filter((l) => l !== null).join("\n");

  const rows: Button[][] = [];
  if (o.status === "ready") rows.push([{ text: "📦 Olib ketdim", callback_data: `d:handed_to_courier:${o.id}` }]);
  if (o.status === "handed_to_courier") rows.push([{ text: "🚚 Yo'ldaman", callback_data: `d:on_the_way:${o.id}` }]);
  if (o.status === "on_the_way") rows.push([{ text: "✅ Yetkazdim", callback_data: `d:delivered:${o.id}` }]);
  const nav: Button[] = [];
  if (o.latitude && o.longitude) nav.push({ text: "🗺 Xarita", url: `https://maps.google.com/?q=${o.latitude},${o.longitude}` });
  nav.push({ text: "📋 Yetkazishlarim", url: courierUrl() });
  rows.push(nav);
  if (!["delivered", "cancelled"].includes(o.status)) rows.push([{ text: "⚠️ Muammo bor", callback_data: `d:problem:${o.id}` }]);
  return { text, reply_markup: { inline_keyboard: rows } };
}
