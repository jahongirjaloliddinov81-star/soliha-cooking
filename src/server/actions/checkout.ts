"use server";

import { after } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { fail, toBusinessError, type ActionResult } from "@/lib/errors";
import { getSessionUser } from "@/lib/auth/guards";
import type { I18nText } from "@/lib/i18n/text";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeUzPhone } from "@/lib/utils";
import { getBusiness } from "@/server/business";
import { processOutbox } from "@/server/notify/outbox";
import { rateLimit } from "@/server/request";

const phone = z.string().transform((v, ctx) => normalizeUzPhone(v) ?? (ctx.addIssue({ code: "custom", message: "phone" }), z.NEVER));

const itemsSchema = z
  .array(
    z.object({
      productId: z.uuid(),
      variantId: z.uuid().nullable(),
      quantity: z.number().int().min(1).max(99),
      note: z.string().max(300).optional(),
    }),
  )
  .min(1)
  .max(40);

const checkoutSchema = z
  .object({
    items: itemsSchema,
    name: z.string().trim().min(2).max(120),
    phone,
    email: z.union([z.literal(""), z.email().max(254)]).optional(),
    fulfillment: z.enum(["delivery", "pickup"]),
    zoneId: z.uuid().optional().or(z.literal("")),
    address: z.string().trim().max(300).optional(),
    district: z.string().trim().max(120).optional(),
    directions: z.string().trim().max(500).optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    scheduledFor: z.iso.datetime({ offset: true }).optional().or(z.literal("")),
    payment: z.enum(["cash", "card_on_delivery", "online"]),
    discountCode: z.string().trim().max(32).optional(),
    note: z.string().trim().max(1000).optional(),
    usePoints: z.boolean().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.fulfillment === "delivery") {
      if (!v.address || v.address.length < 3) ctx.addIssue({ code: "custom", path: ["address"], message: "required" });
      if (!v.zoneId) ctx.addIssue({ code: "custom", path: ["zoneId"], message: "required" });
    }
  });

export type CheckoutInput = z.input<typeof checkoutSchema>;
export type LoyaltyQuote = { enabled: boolean; balance: number; points: number; amount: number; min_redeem?: number; earn_percent?: number; point_value?: number };
export type Quote = {
  subtotal: number; discount_amount: number; delivery_fee: number; tax_amount: number; total: number;
  /** Bonus points this order may use (applied only when the customer ticks the box). */
  loyalty?: LoyaltyQuote;
  loyalty_discount?: number;
  estimated_ready_at: string;
  lines: { product_id: string; variant_id: string | null; name: I18nText; variant: I18nText | null; unit_price: number; quantity: number; line_total: number }[];
};

async function payload(v: z.output<typeof checkoutSchema>) {
  const business = await getBusiness();
  if (!business) throw new Error("BUSINESS_NOT_FOUND");
  const user = await getSessionUser();
  return {
    business_id: business.id,
    user_id: user?.id ?? null,
    locale: await getLocale(),
    source: "web",
    customer: { name: v.name, phone: v.phone, email: v.email || null },
    fulfillment: v.fulfillment,
    delivery_zone_id: v.fulfillment === "delivery" ? v.zoneId : null,
    address_line: v.address ?? null,
    district: v.district ?? null,
    address_directions: v.directions ?? null,
    latitude: v.latitude ?? null,
    longitude: v.longitude ?? null,
    scheduled_for: v.scheduledFor || null,
    payment_method: v.payment,
    discount_code: v.discountCode || null,
    note: v.note || null,
    items: v.items.map((i) => ({ product_id: i.productId, variant_id: i.variantId, quantity: i.quantity, note: i.note ?? null })),
    use_points: v.usePoints === true,
  };
}

function fieldErrors(e: z.ZodError) {
  return Object.fromEntries(e.issues.map((i) => [String(i.path[0]), i.message]));
}

/** Price the cart with the real rules (no order is saved). */
export async function quoteCheckout(input: CheckoutInput): Promise<ActionResult<Quote>> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", fieldErrors(parsed.error));
  if (!(await rateLimit("quote", 120, 600))) return fail("RATE_LIMITED");
  const p = await payload(parsed.data);
  const db = createAdminClient();
  const { data, error } = await db.rpc("quote_order", { p });
  if (error) return fail(toBusinessError(error));
  const quote = data as Quote;
  if (p.user_id) {
    const { data: lq } = await db.rpc("loyalty_quote", { p_business: p.business_id, p_user: p.user_id, p_goods: quote.subtotal - quote.discount_amount });
    const loyalty = lq as LoyaltyQuote | null;
    if (loyalty?.enabled) {
      quote.loyalty = loyalty;
      if (p.use_points && loyalty.amount > 0) {
        quote.loyalty_discount = loyalty.amount;
        quote.total -= loyalty.amount;
      }
    }
  }
  return { ok: true, data: quote };
}

/** Quick discount check from the cart page (pickup pricing, no customer data needed). */
export async function checkDiscount(items: CheckoutInput["items"], code: string): Promise<ActionResult<{ discount: number; subtotal: number }>> {
  const r = await quoteCheckout({ items, name: "Check", phone: "+998900000000", fulfillment: "pickup", payment: "cash", discountCode: code });
  if (!r.ok) {
    // pickup may be disabled; treat only discount errors as relevant here
    if (r.error.startsWith("DISCOUNT") || r.error === "RATE_LIMITED") return r;
    return fail(r.error);
  }
  return { ok: true, data: { discount: r.data.discount_amount, subtotal: r.data.subtotal } };
}

/** Create the real order. Prices are recalculated in the database. */
export async function placeOrderAction(input: CheckoutInput): Promise<ActionResult<{ orderNumber: string; token: string }>> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", fieldErrors(parsed.error));
  if (!(await rateLimit("checkout", 8, 600, parsed.data.phone))) return fail("RATE_LIMITED");
  // Same as place_order; additionally pays part of the order with bonus points when asked.
  const { data, error } = await createAdminClient().rpc("place_order_with_points", { p: await payload(parsed.data) });
  if (error) return fail(toBusinessError(error));
  const r = data as { order_number: string; tracking_token: string };
  after(() => processOutbox({ limit: 10 })); // Telegram to admins right away (retried if it fails)
  return { ok: true, data: { orderNumber: r.order_number, token: r.tracking_token } };
}
