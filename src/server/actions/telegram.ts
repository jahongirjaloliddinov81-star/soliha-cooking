"use server";

import { revalidatePath } from "next/cache";
import { fail, type ActionResult } from "@/lib/errors";
import { getSessionUser } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBusiness } from "@/server/business";
import { rateLimit } from "@/server/request";
import { createLinkToken } from "@/server/telegram/accounts";

/**
 * One-time link that connects the signed-in person's Telegram to their account.
 * Staff get a staff link (their chat then receives work notifications), customers a customer link.
 */
export async function createMyTelegramLink(): Promise<ActionResult<{ url: string }>> {
  const user = await getSessionUser();
  const business = await getBusiness();
  if (!user || !business) return fail("FORBIDDEN");
  if (!(await rateLimit("tg-link", 10, 600, user.id))) return fail("RATE_LIMITED");
  const url = await createLinkToken(business.id, user.roles.length ? "staff" : "customer", user.id, user.id);
  return url ? { ok: true, data: { url } } : fail("GENERIC");
}

export async function setTelegramPreferences(prefs: { orders: boolean; marketing: boolean }): Promise<ActionResult> {
  const user = await getSessionUser();
  const business = await getBusiness();
  if (!user || !business) return fail("FORBIDDEN");
  const { error } = await createAdminClient()
    .from("telegram_accounts")
    .update({ notify_orders: !!prefs.orders, notify_marketing: !!prefs.marketing })
    .eq("business_id", business.id)
    .eq("user_id", user.id);
  if (error) return fail("GENERIC");
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

export async function unlinkMyTelegram(): Promise<ActionResult> {
  const user = await getSessionUser();
  const business = await getBusiness();
  if (!user || !business) return fail("FORBIDDEN");
  const db = createAdminClient();
  const { error } = await db.from("telegram_accounts").update({ user_id: null, linked_at: null }).eq("business_id", business.id).eq("user_id", user.id);
  if (error) return fail("GENERIC");
  // A staff member's personal work chat stops receiving notifications too.
  await db.from("telegram_admin_chats").update({ is_active: false }).eq("business_id", business.id).eq("staff_user_id", user.id);
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}
