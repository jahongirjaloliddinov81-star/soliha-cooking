"use server";

import { z } from "zod";
import { fail, toBusinessError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeUzPhone } from "@/lib/utils";
import { adminAction, bool, i18n, int, must, str } from "@/server/admin/form";

/** Programme rules (managers only; enforced again by RLS). */
export async function saveLoyaltySettings(form: FormData) {
  const earn = Number(str(form, "earn_percent", 6)?.replace(",", "."));
  const row = {
    enabled: bool(form, "enabled"),
    earn_percent: Number.isFinite(earn) ? earn : NaN,
    point_value_uzs: int(form, "point_value_uzs") ?? 1,
    min_redeem_points: int(form, "min_redeem_points") ?? 0,
    max_redeem_percent: int(form, "max_redeem_percent") ?? 0,
    birthday_bonus: int(form, "birthday_bonus") ?? 0,
    expire_after_days: int(form, "expire_after_days"),
    rules_note: i18n(form, "rules_note", 1000),
  };
  const ok = z.object({
    earn_percent: z.number().min(0).max(50),
    point_value_uzs: z.number().int().min(1).max(1000),
    min_redeem_points: z.number().int().min(0).max(100_000_000),
    max_redeem_percent: z.number().int().min(0).max(100),
    birthday_bonus: z.number().int().min(0).max(10_000_000),
    expire_after_days: z.number().int().min(30).max(3650).nullable(),
  }).safeParse(row);
  if (!ok.success) return fail("VALIDATION");
  return adminAction("settings.manage", async ({ db, businessId }) => {
    must(await db.from("loyalty_settings").update(row).eq("business_id", businessId).select("business_id").single());
  });
}

/** Add or remove points for a customer found by phone (reason is stored in the ledger). */
export async function adjustLoyalty(form: FormData) {
  const phone = normalizeUzPhone(str(form, "phone", 30) ?? "");
  const points = int(form, "points");
  const note = str(form, "note", 300);
  if (!phone || !points || !note || note.length < 3) return fail("VALIDATION");
  return adminAction("settings.manage", async ({ db, businessId }) => {
    const { data: c } = await db.from("customers").select("user_id").eq("business_id", businessId).eq("phone", phone).not("user_id", "is", null).maybeSingle();
    let userId = c?.user_id as string | undefined;
    if (!userId) {
      // Staff can't read other profiles through RLS; this lookup runs only after the capability check above.
      const { data: p } = await createAdminClient().from("profiles").select("id").eq("phone", phone).maybeSingle();
      userId = p?.id;
    }
    if (!userId) return fail("NOT_FOUND");
    const { error } = await db.rpc("adjust_loyalty", { p_business: businessId, p_user: userId, p_points: points, p_note: note });
    if (error) return fail(toBusinessError(error));
  });
}
