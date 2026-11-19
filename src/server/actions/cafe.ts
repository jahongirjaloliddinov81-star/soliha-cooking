"use server";

import { after } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { fail, toBusinessError, type ActionResult } from "@/lib/errors";
import { getSessionUser } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeUzPhone } from "@/lib/utils";
import { getBusiness } from "@/server/business";
import { processOutbox } from "@/server/notify/outbox";
import { rateLimit } from "@/server/request";
import { verifyReceipt, type UploadReceipt } from "@/server/uploads";

const phone = z.string().transform((v, ctx) => normalizeUzPhone(v) ?? (ctx.addIssue({ code: "custom", message: "phone" }), z.NEVER));
const opt = (n: number) => z.string().trim().max(n).optional();
const fields = (e: z.ZodError) => Object.fromEntries(e.issues.map((i) => [String(i.path[0]), i.message]));

const cakeSchema = z
  .object({
    customerName: z.string().trim().min(2).max(120),
    customerPhone: phone,
    cakeType: opt(120), shape: opt(120), size: opt(120),
    weightKg: z.coerce.number().min(0.1).max(100).optional().or(z.literal("").transform(() => undefined)),
    portions: z.coerce.number().int().min(1).max(1000).optional().or(z.literal("").transform(() => undefined)),
    flavor: opt(120), filling: opt(120), creamType: opt(120), decorationStyle: opt(200), mainColors: opt(120),
    inscription: opt(200), eventType: opt(120),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    time: z.string().regex(/^\d{2}:\d{2}$/),
    fulfillment: z.enum(["pickup", "delivery"]),
    zoneId: z.union([z.literal(""), z.uuid()]).optional(),
    address: opt(300), directions: opt(500), instructions: opt(3000),
    images: z.array(z.object({ bucket: z.string(), path: z.string(), mime: z.string(), size: z.number(), sig: z.string() })).max(6),
  })
  .superRefine((v, ctx) => {
    if (v.fulfillment === "delivery" && (!v.address || v.address.length < 3)) ctx.addIssue({ code: "custom", path: ["address"], message: "required" });
  });

export type CakeInput = z.input<typeof cakeSchema>;

export async function createCustomCakeRequest(input: CakeInput): Promise<ActionResult<{ token: string; number: string }>> {
  const parsed = cakeSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", fields(parsed.error));
  const v = parsed.data;
  const business = await getBusiness();
  if (!business) return fail("GENERIC");
  if (!v.images.every((r) => r.bucket === "custom-cake-references" && r.path.startsWith(`${business.id}/`) && verifyReceipt(r as UploadReceipt))) {
    return fail("INVALID_FILE");
  }
  if (!(await rateLimit("custom_cake", 5, 3600, v.customerPhone))) return fail("RATE_LIMITED");
  const user = await getSessionUser();
  const { data, error } = await createAdminClient().rpc("create_custom_cake_request", {
    p: {
      business_id: business.id, user_id: user?.id ?? null, locale: await getLocale(),
      customer_name: v.customerName, customer_phone: v.customerPhone,
      cake_type: v.cakeType, shape: v.shape, size: v.size,
      weight_grams: v.weightKg ? Math.round(v.weightKg * 1000) : null, portions: v.portions ?? null,
      flavor: v.flavor, filling: v.filling, cream_type: v.creamType, decoration_style: v.decorationStyle,
      main_colors: v.mainColors, inscription: v.inscription, event_type: v.eventType,
      required_at: `${v.date}T${v.time}:00+05:00`,
      fulfillment: v.fulfillment, delivery_zone_id: v.fulfillment === "delivery" ? v.zoneId || null : null,
      address_line: v.address, address_directions: v.directions, instructions: v.instructions,
      images: v.images.map((i) => ({ path: i.path, mime: i.mime, size: i.size })),
    },
  });
  if (error) return fail(toBusinessError(error));
  after(() => processOutbox({ limit: 10 }));
  const r = data as { tracking_token: string; request_number: string };
  return { ok: true, data: { token: r.tracking_token, number: r.request_number } };
}

export async function respondToQuote(token: string, accept: boolean): Promise<ActionResult> {
  if (!z.uuid().safeParse(token).success) return fail("NOT_FOUND");
  if (!(await rateLimit("quote_response", 10, 600))) return fail("RATE_LIMITED");
  const { error } = await createAdminClient().rpc("respond_to_cake_quote", { p_token: token, p_accept: accept });
  if (error) return fail(toBusinessError(error));
  after(() => processOutbox({ limit: 10 }));
  return { ok: true };
}

const reservationSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerPhone: phone,
  guests: z.coerce.number().int().min(1).max(200),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  tableId: z.union([z.literal(""), z.uuid()]).optional(),
  specialRequests: opt(1000),
});
export type ReservationInput = z.input<typeof reservationSchema>;

export async function createReservationAction(input: ReservationInput): Promise<ActionResult<{ token: string; number: string }>> {
  const parsed = reservationSchema.safeParse(input);
  if (!parsed.success) return fail("VALIDATION", fields(parsed.error));
  const v = parsed.data;
  const business = await getBusiness();
  if (!business) return fail("GENERIC");
  if (!(await rateLimit("reservation", 5, 3600, v.customerPhone))) return fail("RATE_LIMITED");
  const user = await getSessionUser();
  const { data, error } = await createAdminClient().rpc("create_reservation", {
    p: {
      business_id: business.id, user_id: user?.id ?? null, locale: await getLocale(),
      customer_name: v.customerName, customer_phone: v.customerPhone, guests: v.guests,
      starts_at: `${v.date}T${v.time}:00+05:00`, table_id: v.tableId || null, special_requests: v.specialRequests,
    },
  });
  if (error) return fail(toBusinessError(error));
  after(() => processOutbox({ limit: 10 }));
  const r = data as { tracking_token: string; reservation_number: string };
  return { ok: true, data: { token: r.tracking_token, number: r.reservation_number } };
}

/** Free tables for a slot (used when table selection is enabled). */
export async function availableTables(date: string, time: string, guests: number) {
  const business = await getBusiness();
  if (!business || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return [];
  const start = new Date(`${date}T${time}:00+05:00`);
  const end = new Date(start.getTime() + business.settings.reservation_default_duration_minutes * 60e3);
  const db = createAdminClient();
  const [{ data: tables }, { data: busy }] = await Promise.all([
    db.from("cafe_tables").select("id, label, capacity, area").eq("business_id", business.id).eq("is_active", true).gte("capacity", guests).order("capacity"),
    db.from("reservations").select("table_id").eq("business_id", business.id).in("status", ["pending", "confirmed", "arrived"]).lt("starts_at", end.toISOString()).gt("ends_at", start.toISOString()),
  ]);
  const taken = new Set((busy ?? []).map((b) => b.table_id));
  return (tables ?? []).filter((t) => !taken.has(t.id));
}
