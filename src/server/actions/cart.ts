"use server";

import { z } from "zod";
import { getSessionUser } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { getBusiness } from "@/server/business";

const itemSchema = z.object({
  productId: z.uuid(),
  variantId: z.uuid().nullable(),
  quantity: z.number().int().min(1).max(99),
});

/** Load the signed-in user's saved cart (product/variant/qty only). */
export async function loadServerCart() {
  const user = await getSessionUser();
  const business = await getBusiness();
  if (!user || !business) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("carts")
    .select("id, cart_items(product_id, variant_id, quantity)")
    .eq("business_id", business.id)
    .eq("user_id", user.id)
    .maybeSingle();
  return ((data?.cart_items ?? []) as { product_id: string; variant_id: string | null; quantity: number }[]).map((i) => ({
    productId: i.product_id,
    variantId: i.variant_id,
    quantity: i.quantity,
  }));
}

/** Save the cart for the signed-in user (RLS: only their own cart). */
export async function saveServerCart(items: unknown) {
  const parsed = z.array(itemSchema).max(40).safeParse(items);
  if (!parsed.success) return { ok: false };
  const user = await getSessionUser();
  const business = await getBusiness();
  if (!user || !business) return { ok: false };
  const supabase = await createClient();
  const { data: cartRow, error } = await supabase
    .from("carts")
    .upsert({ business_id: business.id, user_id: user.id, updated_at: new Date().toISOString() }, { onConflict: "business_id,user_id" })
    .select("id")
    .single();
  if (error || !cartRow) return { ok: false };
  await supabase.from("cart_items").delete().eq("cart_id", cartRow.id);
  if (parsed.data.length) {
    await supabase.from("cart_items").insert(
      parsed.data.map((i) => ({ cart_id: cartRow.id, product_id: i.productId, variant_id: i.variantId, quantity: i.quantity })),
    );
  }
  return { ok: true };
}

/** Fresh display data for cart lines (names, images, current prices). */
export async function hydrateCartItems(items: { productId: string; variantId: string | null; quantity: number }[]) {
  const business = await getBusiness();
  if (!business || !items.length) return [];
  const supabase = await createClient();
  const ids = [...new Set(items.map((i) => i.productId))].slice(0, 40);
  const { data } = await supabase
    .from("products")
    .select("id, slug, name, price, discount_price, is_available, images:product_images(storage_path, sort_order), variants:product_variants(id, name, price, discount_price, is_available)")
    .eq("business_id", business.id)
    .eq("is_active", true)
    .in("id", ids);
  type Row = {
    id: string; slug: string; name: { uz: string; ru?: string }; price: number; discount_price: number | null;
    images: { storage_path: string; sort_order: number }[];
    variants: { id: string; name: { uz: string; ru?: string }; price: number; discount_price: number | null }[];
  };
  const byId = new Map(((data ?? []) as Row[]).map((p) => [p.id, p]));
  return items.flatMap((i) => {
    const p = byId.get(i.productId);
    if (!p) return [];
    const v = i.variantId ? p.variants.find((x) => x.id === i.variantId) : null;
    if (i.variantId && !v) return [];
    const img = [...p.images].sort((a, b) => a.sort_order - b.sort_order)[0]?.storage_path ?? null;
    return [{
      productId: p.id, variantId: v?.id ?? null, quantity: i.quantity, slug: p.slug, name: p.name,
      variantName: v?.name ?? null, unitPrice: v ? (v.discount_price ?? v.price) : (p.discount_price ?? p.price), image: img,
    }];
  });
}
