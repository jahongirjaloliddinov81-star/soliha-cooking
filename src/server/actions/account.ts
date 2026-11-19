"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, type ActionResult } from "@/lib/errors";
import { getSessionUser } from "@/lib/auth/guards";
import { CUSTOMER_USERNAME_RE, safeNext } from "@/lib/auth/identity";
import { redirect } from "@/i18n/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeUzPhone } from "@/lib/utils";
import { getBusiness } from "@/server/business";
import { rateLimit } from "@/server/request";

const phone = z.string().transform((v, ctx) => normalizeUzPhone(v) ?? (ctx.addIssue({ code: "custom", message: "phone" }), z.NEVER));

const username = z
  .string()
  .trim()
  .transform((v) => v.replace(/^@/, "").toLowerCase())
  .refine((v) => CUSTOMER_USERNAME_RE.test(v), "username");

/** In the profile editor the username may be left empty (staff accounts have none). */
const optionalUsername = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v.replace(/^@/, "").toLowerCase() : null))
  .refine((v) => v === null || CUSTOMER_USERNAME_RE.test(v), "username");

const birthDate = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || null)
  .refine((v) => v === null || (/^\d{4}-\d{2}-\d{2}$/.test(v) && v >= "1900-01-01" && new Date(v).getTime() <= Date.now()), "birthDate");

/** Field errors for "already used by someone else" checks. */
async function taken(userId: string, fields: { username?: string | null; phone?: string | null }) {
  const db = createAdminClient();
  const out: Record<string, string> = {};
  if (fields.username) {
    const { data } = await db.from("profiles").select("id").eq("username", fields.username).neq("id", userId).limit(1).maybeSingle();
    if (data) out.username = "taken";
  }
  if (fields.phone) {
    const { data } = await db.from("profiles").select("id").eq("phone", fields.phone).neq("id", userId).limit(1).maybeSingle();
    if (data) out.phone = "taken";
  }
  return out;
}

const fieldErrors = (issues: z.core.$ZodIssue[]) => Object.fromEntries(issues.map((i) => [String(i.path[0]), i.message]));

export async function updateProfile(_: unknown, form: FormData): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return fail("FORBIDDEN");
  const parsed = z
    .object({ fullName: z.string().trim().min(2).max(120), username: optionalUsername, birthDate, phone, preferredLocale: z.enum(["uz", "ru"]) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("VALIDATION", fieldErrors(parsed.error.issues));
  const clash = await taken(user.id, { username: parsed.data.username, phone: parsed.data.phone });
  if (Object.keys(clash).length) return fail("VALIDATION", clash);
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      username: parsed.data.username,
      birth_date: parsed.data.birthDate,
      phone: parsed.data.phone,
      preferred_locale: parsed.data.preferredLocale,
    })
    .eq("id", user.id);
  if (error) return /username/i.test(error.message) ? fail("VALIDATION", { username: "taken" }) : fail("GENERIC");
  revalidatePath("/[locale]/account", "layout");
  return { ok: true };
}

/** New customers finish sign-up after their first login: name, @username, optional birthday (and phone for Google accounts). */
export async function completeSignup(_: unknown, form: FormData): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return fail("FORBIDDEN");
  if (!(await rateLimit("signup", 20, 3600, user.id))) return fail("RATE_LIMITED");
  const supabase = await createClient();
  const { data: current } = await supabase.from("profiles").select("phone").eq("id", user.id).single();
  const optionalPhone = z
    .string()
    .trim()
    .optional()
    .transform((v, ctx) => (!v ? null : normalizeUzPhone(v) ?? (ctx.addIssue({ code: "custom", message: "phone" }), z.NEVER)));
  const parsed = z
    .object({ fullName: z.string().trim().min(2).max(120), username, birthDate, phone: optionalPhone, preferredLocale: z.enum(["uz", "ru"]) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("VALIDATION", fieldErrors(parsed.error.issues));
  // A phone proven via Telegram is kept; Google accounts may add one here.
  const newPhone = current?.phone ? null : parsed.data.phone;
  const clash = await taken(user.id, { username: parsed.data.username, phone: newPhone });
  if (Object.keys(clash).length) return fail("VALIDATION", clash);
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      username: parsed.data.username,
      birth_date: parsed.data.birthDate,
      preferred_locale: parsed.data.preferredLocale,
      onboarded_at: new Date().toISOString(),
      ...(newPhone ? { phone: newPhone } : {}),
    })
    .eq("id", user.id);
  if (error) return /username/i.test(error.message) ? fail("VALIDATION", { username: "taken" }) : fail("GENERIC");
  revalidatePath("/[locale]", "layout");
  redirect({ href: safeNext(form.get("next")) ?? "/account", locale: parsed.data.preferredLocale });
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
