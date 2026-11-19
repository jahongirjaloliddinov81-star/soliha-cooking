"use server";

import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { hydrateCartItems } from "@/server/actions/cart";

/** Items of a previous order (by its private tracking token), with current prices. */
export async function reorderItems(token: string) {
  if (!z.uuid().safeParse(token).success) return [];
  const db = createAdminClient();
  const { data: order } = await db.from("orders").select("id").eq("tracking_token", token).maybeSingle();
  if (!order) return [];
  const { data: items } = await db.from("order_items").select("product_id, variant_id, quantity").eq("order_id", order.id);
  return hydrateCartItems(
    (items ?? []).filter((i) => i.product_id).map((i) => ({ productId: i.product_id as string, variantId: i.variant_id as string | null, quantity: i.quantity as number })),
  );
}
