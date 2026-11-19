import "server-only";
import { getSessionUser } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

export async function getFavoriteIds(): Promise<Set<string>> {
  const user = await getSessionUser();
  if (!user) return new Set();
  const supabase = await createClient();
  const { data } = await supabase.from("favorites").select("product_id").eq("user_id", user.id);
  return new Set((data ?? []).map((r) => r.product_id as string));
}
