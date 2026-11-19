"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, type ActionResult } from "@/lib/errors";
import { getSessionUser } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeUzPhone } from "@/lib/utils";
import { getBusiness } from "@/server/business";
import { rateLimit } from "@/server/request";

const phone = z.string().transform((v, ctx) => normalizeUzPhone(v) ?? (ctx.addIssue({ code: "custom", message: "phone" }), z.NEVER));

export async function updateProfile(_: unknown, form: FormData): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return fail("FORBIDDEN");
  const parsed = z
    .object({ fullName: z.string().trim().min(2).max(120), phone, preferredLocale: z.enum(["uz", "ru"]) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("VALIDATION", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  const { data: other } = await createAdminClient().from("profiles").select("id").eq("phone", parsed.data.phone).neq("id", user.id).limit(1).maybeSingle();
  if (other) return fail("VALIDATION", { phone: "taken" });
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, phone: parsed.data.phone, preferred_locale: parsed.data.preferredLocale })
    .eq("id", user.id);
  if (error) return fail("GENERIC");
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

const addressSchema = z.object({
  label: z.string().trim().max(40).optional(),
  addressLine: z.string().trim().min(3).max(300),
  district: z.string().trim().max(120).optional(),
  directions: z.string().trim().max(500).optional(),
  isDefault: z.literal("on").optional(),
});

export async function addAddress(_: unknown, form: FormData): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return fail("FORBIDDEN");
  const parsed = addressSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("VALIDATION", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  const supabase = await createClient();
  const { count } = await supabase.from("addresses").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  if ((count ?? 0) >= 10) return fail("VALIDATION");
  const makeDefault = parsed.data.isDefault === "on" || !count;
  if (makeDefault) await supabase.from("addresses").update({ is_default: false }).eq("user_id", user.id);
  const { error } = await supabase.from("addresses").insert({
    user_id: user.id,
    label: parsed.data.label || null,
    address_line: parsed.data.addressLine,
    district: parsed.data.district || null,
    directions: parsed.data.directions || null,
    is_default: makeDefault,
  });
  if (error) return fail("GENERIC");
  revalidatePath("/[locale]/account/addresses", "page");
  return { ok: true };
}

export async function deleteAddress(id: string) {
  const user = await getSessionUser();
  if (!user || !z.uuid().safeParse(id).success) return;
  await (await createClient()).from("addresses").delete().eq("id", id).eq("user_id", user.id);
  revalidatePath("/[locale]/account/addresses", "page");
}

export async function setDefaultAddress(id: string) {
  const user = await getSessionUser();
  if (!user || !z.uuid().safeParse(id).success) return;
  const supabase = await createClient();
  await supabase.from("addresses").update({ is_default: false }).eq("user_id", user.id);
  await supabase.from("addresses").update({ is_default: true }).eq("id", id).eq("user_id", user.id);
  revalidatePath("/[locale]/account/addresses", "page");
}

export async function submitReview(_: unknown, form: FormData): Promise<ActionResult> {
  const user = await getSessionUser();
  const business = await getBusiness();
  if (!user || !business) return fail("FORBIDDEN");
  const parsed = z
    .object({
      rating: z.coerce.number().int().min(1).max(5),
      body: z.string().trim().min(5).max(2000),
      productId: z.union([z.literal(""), z.uuid()]).optional(),
      locale: z.enum(["uz", "ru"]),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("VALIDATION", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  if (!(await rateLimit("review", 5, 86400, user.id))) return fail("RATE_LIMITED");
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  // RLS only allows inserting a *pending* review as yourself — admins approve it.
  const { error } = await supabase.from("reviews").insert({
    business_id: business.id,
    user_id: user.id,
    product_id: parsed.data.productId || null,
    author_name: (profile?.full_name ?? user.fullName ?? "Mijoz").slice(0, 80),
    rating: parsed.data.rating,
    body: parsed.data.body,
    locale: parsed.data.locale,
  });
  if (error) return fail("GENERIC");
  revalidatePath("/[locale]/account/reviews", "page");
  return { ok: true };
}

export async function markAllNotificationsRead() {
  const user = await getSessionUser();
  if (!user) return;
  await (await createClient()).from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  revalidatePath("/[locale]/account/notifications", "page");
}
