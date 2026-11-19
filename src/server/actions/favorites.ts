"use server";

import { z } from "zod";
import { getSessionUser } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

export async function toggleFavorite(productId: string): Promise<{ ok: boolean; favored?: boolean; needsLogin?: boolean }> {
  if (!z.uuid().safeParse(productId).success) return { ok: false };
  const user = await getSessionUser();
  if (!user) return { ok: false, needsLogin: true };
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("favorites")
    .select("product_id")
    .eq("user_id", user.id)
    .eq("product_id", productId)
    .maybeSingle();
  if (existing) {
    await supabase.from("favorites").delete().eq("user_id", user.id).eq("product_id", productId);
    return { ok: true, favored: false };
  }
  const { error } = await supabase.from("favorites").insert({ user_id: user.id, product_id: productId });
  return { ok: !error, favored: !error };
}
