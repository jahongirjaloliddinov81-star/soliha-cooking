"use server";

import { getLocale } from "next-intl/server";
import { z } from "zod";
import { isSupabaseConfigured, publicEnv } from "@/config/env";
import { redirect } from "@/i18n/navigation";
import { assertCapability, getSessionUser } from "@/lib/auth/guards";
import { phoneEmail, staffEmail, USERNAME_RE } from "@/lib/auth/identity";
import { staffHome, type AppRole } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeUzPhone } from "@/lib/utils";
import { getBusiness } from "@/server/business";
import { rateLimit } from "@/server/request";

export type AuthState =
  | { error?: "invalid" | "rateLimited" | "notConfigured" | "validation" | "phoneTaken" | "emailTaken" | "generic"; fields?: Record<string, string>; ok?: boolean }
  | undefined;

/** Only allow same-site relative redirects ("/admin", not "//evil.com"). */
function safeNext(next: unknown): string | null {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  return next;
}

/** Resolve what the person typed (phone, email or staff username) to the account email. */
async function resolveEmail(identifier: string): Promise<string | null> {
  const id = identifier.trim();
  if (id.includes("@")) return id.toLowerCase();
  const phone = normalizeUzPhone(id);
  if (phone) {
    const { data } = await createAdminClient().from("profiles").select("email").eq("phone", phone).limit(1).maybeSingle();
    return data?.email ?? phoneEmail(phone);
  }
  if (USERNAME_RE.test(id.toLowerCase())) return staffEmail(id);
  return null;
}

async function rolesFor(supabase: Awaited<ReturnType<typeof createClient>>) {
  const business = await getBusiness();
  const { data } = await supabase.rpc("my_staff_roles");
  return ((data ?? []) as { business_id: string; role: AppRole }[]).filter((r) => r.business_id === business?.id).map((r) => r.role);
}

export async function loginAction(_prev: AuthState, form: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured()) return { error: "notConfigured" };
  const parsed = z.object({ identifier: z.string().trim().min(3).max(254), password: z.string().min(6).max(200) }).safeParse({
    identifier: form.get("identifier"),
    password: form.get("password"),
  });
  if (!parsed.success) return { error: "validation" };
  if (!(await rateLimit("login", 10, 600, parsed.data.identifier.toLowerCase()))) return { error: "rateLimited" };

  const email = await resolveEmail(parsed.data.identifier);
  if (!email) return { error: "invalid" };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: parsed.data.password });
  if (error) return { error: "invalid" };

  const locale = await getLocale();
  const next = safeNext(form.get("next"));
  if (next) redirect({ href: next, locale });
  redirect({ href: staffHome(await rolesFor(supabase)) ?? "/account", locale });
}

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().transform((v, ctx) => normalizeUzPhone(v) ?? (ctx.addIssue({ code: "custom", message: "phone" }), z.NEVER)),
  email: z.union([z.literal(""), z.email().max(254)]),
  password: z.string().min(8).max(200),
});

export async function registerAction(_prev: AuthState, form: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured()) return { error: "notConfigured" };
  const parsed = registerSchema.safeParse({
    fullName: form.get("fullName"),
    phone: form.get("phone"),
    email: form.get("email") ?? "",
    password: form.get("password"),
  });
  if (!parsed.success) return { error: "validation", fields: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  if (!(await rateLimit("register", 5, 3600))) return { error: "rateLimited" };

  const admin = createAdminClient();
  const { data: taken } = await admin.from("profiles").select("id").eq("phone", parsed.data.phone).limit(1).maybeSingle();
  if (taken) return { error: "phoneTaken" };

  const locale = await getLocale();
  const email = parsed.data.email ? parsed.data.email.toLowerCase() : phoneEmail(parsed.data.phone);
  const { error } = await admin.auth.admin.createUser({
    email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { full_name: parsed.data.fullName, phone: parsed.data.phone, locale },
  });
  if (error) return { error: /already|registered|exists/i.test(error.message) ? "emailTaken" : "generic" };

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password: parsed.data.password });
  if (signInError) return { error: "generic" };
  redirect({ href: safeNext(form.get("next")) ?? "/account", locale });
}

export async function logoutAction() {
  if (isSupabaseConfigured()) await (await createClient()).auth.signOut();
  redirect({ href: "/", locale: await getLocale() });
}

/** Password reset by email (only for accounts with a real email address). */
export async function requestPasswordReset(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.email().safeParse(String(form.get("email") ?? "").trim());
  if (!parsed.success) return { error: "validation" };
  if (!(await rateLimit("reset", 3, 3600))) return { error: "rateLimited" };
  const supabase = await createClient();
  const locale = await getLocale();
  await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${publicEnv.siteUrl}/auth/confirm?next=${encodeURIComponent(`${locale === "ru" ? "/ru" : ""}/account/password`)}`,
  });
  return { ok: true }; // same answer whether or not the email exists
}

export async function changePassword(_prev: AuthState, form: FormData): Promise<AuthState> {
  const user = await getSessionUser();
  if (!user) return { error: "invalid" };
  const parsed = z.string().min(8).max(200).safeParse(form.get("password"));
  if (!parsed.success || form.get("password") !== form.get("confirm")) return { error: "validation" };
  const { error } = await (await createClient()).auth.updateUser({ password: parsed.data });
  return error ? { error: "generic" } : { ok: true };
}

/** Used by Admin → Staff: reset a worker's password (never shown afterwards). */
export async function adminResetStaffPassword(userId: string, password: string) {
  await assertCapability("staff.manage");
  if (!z.uuid().safeParse(userId).success || password.length < 8) return { ok: false };
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, { password });
  return { ok: !error };
}
