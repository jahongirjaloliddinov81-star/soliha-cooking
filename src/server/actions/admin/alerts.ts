"use server";

import { AuthorizationError, assertCapability } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { getBusiness } from "@/server/business";

export type AlertItem = { key: string; kind: "order" | "cake" | "reservation" | "message"; number: string; name: string; created_at: string; href: string };
export type AlertSummary = { counts: { orders: number; cakes: number; reservations: number; messages: number }; items: AlertItem[] };

/**
 * What needs attention right now (RLS-filtered for the signed-in staff member):
 * new orders, open custom-cake requests, pending reservations, unread messages.
 */
export async function adminAlerts(): Promise<AlertSummary | null> {
  let roles;
  try {
    roles = (await assertCapability("dashboard.view")).roles;
  } catch (e) {
    if (e instanceof AuthorizationError) return null;
    throw e;
  }
  const business = await getBusiness();
  if (!business) return null;
  const db = await createClient();
  const none = Promise.resolve({ data: [] as never[], count: 0 });
  const [orders, cakes, reservations, messages] = await Promise.all([
    can(roles, "orders.manage")
      ? db.from("orders").select("id, order_number, customer_name, created_at", { count: "exact" }).eq("business_id", business.id).in("status", ["received", "pending_confirmation"]).order("created_at", { ascending: false }).limit(10)
      : none,
    can(roles, "customCakes.manage")
      ? db.from("custom_cake_requests").select("id, request_number, customer_name, created_at", { count: "exact" }).eq("business_id", business.id).in("status", ["new", "accepted"]).order("created_at", { ascending: false }).limit(10)
      : none,
    can(roles, "reservations.manage")
      ? db.from("reservations").select("id, reservation_number, customer_name, created_at", { count: "exact" }).eq("business_id", business.id).eq("status", "pending").order("created_at", { ascending: false }).limit(10)
      : none,
    can(roles, "messages.view")
      ? db.from("contact_messages").select("id, name, created_at", { count: "exact" }).eq("business_id", business.id).is("handled_at", null).order("created_at", { ascending: false }).limit(10)
      : none,
  ]);
  type Row = { id: string; created_at: string; order_number?: string; request_number?: string; reservation_number?: string; customer_name?: string; name?: string };
  const items: AlertItem[] = [
    ...((orders.data ?? []) as Row[]).map((r) => ({ key: `o:${r.id}`, kind: "order" as const, number: r.order_number ?? "", name: r.customer_name ?? "", created_at: r.created_at, href: `/admin/orders/${r.id}` })),
    ...((cakes.data ?? []) as Row[]).map((r) => ({ key: `c:${r.id}`, kind: "cake" as const, number: r.request_number ?? "", name: r.customer_name ?? "", created_at: r.created_at, href: `/admin/custom-cakes/${r.id}` })),
    ...((reservations.data ?? []) as Row[]).map((r) => ({ key: `r:${r.id}`, kind: "reservation" as const, number: r.reservation_number ?? "", name: r.customer_name ?? "", created_at: r.created_at, href: `/admin/reservations?focus=${r.id}` })),
    ...((messages.data ?? []) as Row[]).map((r) => ({ key: `m:${r.id}`, kind: "message" as const, number: "", name: r.name ?? "", created_at: r.created_at, href: "/admin/messages" })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 15);
  return {
    counts: { orders: orders.count ?? 0, cakes: cakes.count ?? 0, reservations: reservations.count ?? 0, messages: messages.count ?? 0 },
    items,
  };
}
