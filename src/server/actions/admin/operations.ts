"use server";

import { after } from "next/server";
import { z } from "zod";
import { fail } from "@/lib/errors";
import { adminAction, bool, i18n, int, must, str } from "@/server/admin/form";
import { processOutbox } from "@/server/notify/outbox";

const uuid = z.uuid();
const kick = () => after(() => processOutbox({ limit: 10 }));
const tz = (local: string | null) => (local ? new Date(`${local}:00+05:00`).toISOString() : null);

// ---------------------------------------------------------------- custom cakes
const CAKE_MANUAL = ["new", "under_review", "waiting_customer", "rejected", "cancelled"] as const;

export async function setCakeStatus(id: string, status: (typeof CAKE_MANUAL)[number]) {
  if (!uuid.safeParse(id).success || !CAKE_MANUAL.includes(status)) return fail("VALIDATION");
  return adminAction("customCakes.manage", async ({ db }) => {
    must(await db.from("custom_cake_requests").update({ status }).eq("id", id));
    kick();
  });
}

export async function sendCakeQuote(id: string, form: FormData) {
  const price = int(form, "quoted_price");
  if (!uuid.safeParse(id).success || !price || price <= 0) return fail("VALIDATION", { quoted_price: "required" });
  return adminAction("customCakes.manage", async ({ db, userId }) => {
    must(await db.from("custom_cake_requests").update({
      status: "quoted", quoted_price: price, quoted_prep_minutes: int(form, "quoted_prep_minutes"),
      quote_note: str(form, "quote_note", 1000), quoted_at: new Date().toISOString(), quoted_by: userId,
    }).eq("id", id));
    kick();
  });
}

/** Staff can also record acceptance given by phone. */
export async function markCakeAccepted(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("customCakes.manage", async ({ db }) => {
    const r = must(await db.from("custom_cake_requests").select("quoted_price").eq("id", id).single());
    if (!r.quoted_price) throw new Error("QUOTE_NOT_ACCEPTED");
    must(await db.from("custom_cake_requests").update({ status: "accepted", customer_responded_at: new Date().toISOString() }).eq("id", id));
    kick();
  });
}

export async function convertCakeToOrder(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction<{ order_id: string }>("customCakes.manage", async ({ db }) => {
    const r = must(await db.rpc("convert_custom_cake_to_order", { p_request_id: id })) as { order_id: string };
    kick();
    return r;
  });
}

export async function updateCakeDetails(id: string, form: FormData) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("customCakes.manage", async ({ db }) => {
    const kg = Number(String(form.get("weight_kg") ?? "").replace(",", "."));
    const required = str(form, "required_at", 20);
    must(await db.from("custom_cake_requests").update({
      cake_type: str(form, "cake_type", 120), shape: str(form, "shape", 120), size: str(form, "size", 120),
      weight_grams: kg > 0 ? Math.round(kg * 1000) : null, portions: int(form, "portions"),
      flavor: str(form, "flavor", 120), filling: str(form, "filling", 120), cream_type: str(form, "cream_type", 120),
      decoration_style: str(form, "decoration_style", 200), main_colors: str(form, "main_colors", 120),
      inscription: str(form, "inscription", 200), event_type: str(form, "event_type", 120),
      instructions: str(form, "instructions", 3000),
      ...(required ? { required_at: tz(required) } : {}),
    }).eq("id", id));
  });
}

// ---------------------------------------------------------------- reservations
const RES_STATUSES = ["pending", "confirmed", "rejected", "cancelled", "arrived", "completed", "no_show"] as const;

export async function setReservationStatus(id: string, status: (typeof RES_STATUSES)[number]) {
  if (!uuid.safeParse(id).success || !RES_STATUSES.includes(status)) return fail("VALIDATION");
  return adminAction("reservations.manage", async ({ db }) => {
    must(await db.from("reservations").update({ status }).eq("id", id));
    kick();
  });
}

export async function rescheduleReservation(id: string, form: FormData) {
  const start = str(form, "starts_at", 20);
  const minutes = int(form, "duration") ?? 120;
  if (!uuid.safeParse(id).success || !start) return fail("VALIDATION");
  return adminAction("reservations.manage", async ({ db }) => {
    const s = new Date(`${start}:00+05:00`);
    const tableId = str(form, "table_id", 40);
    const { error } = await db.from("reservations").update({
      starts_at: s.toISOString(), ends_at: new Date(s.getTime() + minutes * 60e3).toISOString(),
      table_id: tableId, guests: int(form, "guests") ?? undefined,
    }).eq("id", id);
    if (error) throw new Error(/no_overlap|exclusion/i.test(error.message) ? "TABLE_ALREADY_BOOKED" : error.message);
    kick();
  });
}

export async function saveTable(id: string | null, form: FormData) {
  const label = str(form, "label", 40);
  const capacity = int(form, "capacity");
  if (!label || !capacity || capacity < 1) return fail("VALIDATION");
  return adminAction("settings.manage", async ({ db, businessId }) => {
    const row = { business_id: businessId, label, capacity, area: str(form, "area", 60), is_active: bool(form, "is_active"), sort_order: int(form, "sort_order") ?? 0 };
    if (id) must(await db.from("cafe_tables").update(row).eq("id", id));
    else must(await db.from("cafe_tables").insert(row));
  });
}

export async function deleteTable(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("settings.manage", async ({ db }) => void must(await db.from("cafe_tables").delete().eq("id", id)));
}

// ---------------------------------------------------------------- delivery
export async function saveZone(id: string | null, form: FormData) {
  const name = i18n(form, "name", 120);
  const fee = int(form, "fee");
  if (!name || fee == null || fee < 0) return fail("VALIDATION");
  return adminAction("delivery.configure", async ({ db, businessId }) => {
    const row = {
      business_id: businessId, name, description: i18n(form, "description", 300), fee,
      min_order_amount: int(form, "min_order_amount"), free_delivery_threshold: int(form, "free_delivery_threshold"),
      eta_minutes: int(form, "eta_minutes") ?? 60, is_active: bool(form, "is_active"), sort_order: int(form, "sort_order") ?? 0,
    };
    if (id) must(await db.from("delivery_zones").update(row).eq("id", id));
    else must(await db.from("delivery_zones").insert(row));
  });
}

export async function deleteZone(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("delivery.configure", async ({ db }) => void must(await db.from("delivery_zones").delete().eq("id", id)));
}

export async function saveDeliverySettings(form: FormData) {
  return adminAction("delivery.configure", async ({ db, businessId }) => {
    const hours = deliveryHoursFrom(form);
    must(await db.from("business_settings").update({
      delivery_enabled: bool(form, "delivery_enabled"), pickup_enabled: bool(form, "pickup_enabled"),
      ordering_enabled: bool(form, "ordering_enabled"),
      min_order_amount: int(form, "min_order_amount") ?? 0, free_delivery_threshold: int(form, "free_delivery_threshold"),
      default_prep_minutes: int(form, "default_prep_minutes") ?? 60, delivery_hours: hours,
    }).eq("business_id", businessId));
  });
}

function deliveryHoursFrom(form: FormData) {
  const out: Record<string, { open: string; close: string } | { closed: true }> = {};
  for (const d of ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]) {
    const open = str(form, `dh_${d}_open`, 5);
    const close = str(form, `dh_${d}_close`, 5);
    if (bool(form, `dh_${d}_closed`)) out[d] = { closed: true };
    else if (open && close) out[d] = { open, close };
  }
  return out;
}

// ---------------------------------------------------------------- discounts & promotions
export async function saveDiscount(id: string | null, form: FormData) {
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  const type = form.get("type") === "fixed" ? "fixed" : "percent";
  const value = int(form, "value");
  if (!/^[A-Z0-9_-]{3,32}$/.test(code) || !value || value <= 0 || (type === "percent" && value > 100)) return fail("VALIDATION");
  return adminAction("promotions.manage", async ({ db, businessId }) => {
    const row = {
      business_id: businessId, code, type, value, description: i18n(form, "description", 200),
      max_discount_amount: int(form, "max_discount_amount"), min_order_amount: int(form, "min_order_amount") ?? 0,
      max_uses: int(form, "max_uses"), max_uses_per_customer: int(form, "max_uses_per_customer"),
      starts_at: tz(str(form, "starts_at", 20)), ends_at: tz(str(form, "ends_at", 20)), is_active: bool(form, "is_active"),
    };
    if (id) must(await db.from("discount_codes").update(row).eq("id", id));
    else must(await db.from("discount_codes").insert(row));
  });
}

export async function deleteDiscount(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("promotions.manage", async ({ db }) => void must(await db.from("discount_codes").delete().eq("id", id)));
}

export async function savePromotion(id: string | null, form: FormData) {
  const title = i18n(form, "title", 120);
  if (!title) return fail("VALIDATION");
  const link = str(form, "link_url", 300);
  if (link && !(link.startsWith("/") && !link.startsWith("//"))) return fail("VALIDATION", { link_url: "relative" });
  return adminAction("promotions.manage", async ({ db, businessId }) => {
    const row = {
      business_id: businessId, title, subtitle: i18n(form, "subtitle", 200), image_path: str(form, "image_path", 500),
      link_url: link, placement: "home_banner", sort_order: int(form, "sort_order") ?? 0,
      starts_at: tz(str(form, "starts_at", 20)), ends_at: tz(str(form, "ends_at", 20)), is_active: bool(form, "is_active"),
    };
    if (id) must(await db.from("promotions").update(row).eq("id", id));
    else must(await db.from("promotions").insert(row));
  });
}

export async function deletePromotion(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("promotions.manage", async ({ db }) => void must(await db.from("promotions").delete().eq("id", id)));
}
