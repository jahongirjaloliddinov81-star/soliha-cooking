"use server";

import { after } from "next/server";
import { z } from "zod";
import { fail } from "@/lib/errors";
import { adminAction, must, str } from "@/server/admin/form";
import { processOutbox } from "@/server/notify/outbox";

const ORDER_STATUSES = ["received", "pending_confirmation", "confirmed", "preparing", "ready", "handed_to_courier", "on_the_way", "delivered", "picked_up", "cancelled"] as const;
type Channel = "admin" | "kitchen" | "delivery";

async function setStatus(capability: "orders.manage" | "kitchen.updateStatus" | "delivery.myOrders", channel: Channel, orderId: string, status: string, note?: string) {
  if (!z.uuid().safeParse(orderId).success || !ORDER_STATUSES.includes(status as never)) return fail("VALIDATION");
  return adminAction(capability, async ({ db }) => {
    must(await db.rpc("set_order_status", { p_order_id: orderId, p_status: status, p_note: note?.slice(0, 500) || null, p_channel: channel }));
    after(() => processOutbox({ limit: 10 }));
  }, ["/[locale]/admin", "/[locale]/kitchen", "/[locale]/courier"]);
}

export const adminSetOrderStatus = async (orderId: string, status: string, note?: string) => setStatus("orders.manage", "admin", orderId, status, note);
export const kitchenSetOrderStatus = async (orderId: string, status: "preparing" | "ready") => setStatus("kitchen.updateStatus", "kitchen", orderId, status);
export const courierSetOrderStatus = async (orderId: string, status: "handed_to_courier" | "on_the_way" | "delivered") => setStatus("delivery.myOrders", "delivery", orderId, status);

export async function kitchenAccept(orderId: string) {
  if (!z.uuid().safeParse(orderId).success) return fail("VALIDATION");
  return adminAction("kitchen.updateStatus", async ({ db }) => void must(await db.rpc("kitchen_accept", { p_order_id: orderId })), "/[locale]/kitchen");
}

export async function kitchenNote(orderId: string, note: string) {
  if (!z.uuid().safeParse(orderId).success) return fail("VALIDATION");
  return adminAction("kitchen.updateStatus", async ({ db }) => void must(await db.rpc("kitchen_set_note", { p_order_id: orderId, p_note: note.slice(0, 1000) })), "/[locale]/kitchen");
}

export async function assignCourier(orderId: string, courierId: string | null) {
  if (!z.uuid().safeParse(orderId).success || (courierId && !z.uuid().safeParse(courierId).success)) return fail("VALIDATION");
  return adminAction("orders.manage", async ({ db, userId }) => {
    if (!courierId) {
      must(await db.from("delivery_assignments").delete().eq("order_id", orderId));
      return;
    }
    must(await db.from("delivery_assignments").upsert({ order_id: orderId, courier_id: courierId, assigned_by: userId, assigned_at: new Date().toISOString(), status: "assigned" }, { onConflict: "order_id" }));
  });
}

export async function updateDeliveryInfo(orderId: string, form: FormData) {
  if (!z.uuid().safeParse(orderId).success) return fail("VALIDATION");
  return adminAction("orders.manage", async ({ db }) => {
    const scheduled = str(form, "scheduled_for", 40);
    must(await db.from("orders").update({
      address_line: str(form, "address_line", 300),
      district: str(form, "district", 120),
      address_directions: str(form, "address_directions", 500),
      customer_phone: str(form, "customer_phone", 20) ?? undefined,
      scheduled_for: scheduled ? new Date(`${scheduled}:00+05:00`).toISOString() : null,
      delivery_zone_id: str(form, "delivery_zone_id", 40),
    }).eq("id", orderId));
  });
}

export async function addInternalNote(entity: "order" | "customer" | "custom_cake_request" | "reservation", entityId: string, form: FormData) {
  const body = str(form, "body", 4000);
  if (!body || !z.uuid().safeParse(entityId).success) return fail("VALIDATION");
  return adminAction("orders.manage", async ({ db, businessId, userId }) => {
    must(await db.from("internal_notes").insert({ business_id: businessId, entity_type: entity, entity_id: entityId, author_id: userId, body }));
  });
}

export async function setPaymentStatus(orderId: string, status: "unpaid" | "paid" | "refunded") {
  if (!z.uuid().safeParse(orderId).success) return fail("VALIDATION");
  return adminAction("orders.manage", async ({ db, userId }) => {
    const order = must(await db.from("orders").select("total, payment_method").eq("id", orderId).single());
    must(await db.from("orders").update({ payment_status: status }).eq("id", orderId));
    if (status === "paid") {
      must(await db.from("payments").insert({ order_id: orderId, method: order.payment_method, amount: order.total, status: "paid", recorded_by: userId, paid_at: new Date().toISOString() }));
    }
  });
}

export async function updateCustomer(customerId: string, form: FormData) {
  if (!z.uuid().safeParse(customerId).success) return fail("VALIDATION");
  return adminAction("customers.manage", async ({ db }) => {
    const status = form.get("status") === "blocked" ? "blocked" : "active";
    must(await db.from("customers").update({ status, full_name: str(form, "full_name", 120) ?? undefined, email: str(form, "email", 254) }).eq("id", customerId));
  });
}

export async function markMessageHandled(id: string) {
  if (!z.uuid().safeParse(id).success) return fail("VALIDATION");
  return adminAction("messages.view", async ({ db, userId }) => {
    must(await db.from("contact_messages").update({ handled_at: new Date().toISOString(), handled_by: userId }).eq("id", id));
  });
}

