"use server";

import { getLocale } from "next-intl/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/config/env";
import { redirect } from "@/i18n/navigation";
import { assertCapability, getSessionUser } from "@/lib/auth/guards";
import { staffEmail, USERNAME_RE } from "@/lib/auth/identity";
import { staffHome, type AppRole } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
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

/** Staff sign in with the login (username) the administrator created; a real email also works. */
function resolveEmail(identifier: string): string | null {
  const id = identifier.trim().toLowerCase();
  if (id.includes("@")) return id;
  if (USERNAME_RE.test(id)) return staffEmail(id);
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

  const email = resolveEmail(parsed.data.identifier);
  if (!email) return { error: "invalid" };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: parsed.data.password });
  if (error) return { error: "invalid" };

  const locale = await getLocale();
  const next = safeNext(form.get("next"));
  if (next) redirect({ href: next, locale });
  redirect({ href: staffHome(await rolesFor(supabase)) ?? "/account", locale });
}

export async function logoutAction() {
  if (isSupabaseConfigured()) await (await createClient()).auth.signOut();
  redirect({ href: "/", locale: await getLocale() });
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
