"use server";

import { headers } from "next/headers";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/config/env";
import { redirect } from "@/i18n/navigation";
import { staffHome, type AppRole } from "@/lib/auth/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getBusiness } from "@/server/business";

export type LoginState = { error?: "invalid" | "rateLimited" | "notConfigured" | "validation" } | undefined;

const schema = z.object({
  email: z.email().max(254),
  password: z.string().min(6).max(200),
  next: z.string().max(300).optional(),
});

/** Only allow same-site relative redirects ("/admin", not "//evil.com"). */
function safeNext(next: string | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  return next;
}

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  if (!isSupabaseConfigured()) return { error: "notConfigured" };

  const parsed = schema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") || undefined,
  });
  if (!parsed.success) return { error: "validation" };

  // 10 attempts per 10 minutes per IP + email
  const admin = createAdminClient();
  const key = `login:${await clientIp()}:${parsed.data.email.toLowerCase()}`;
  const { data: allowed, error: rlError } = await admin.rpc("hit_rate_limit", {
    p_key: key,
    p_max: 10,
    p_window_seconds: 600,
  });
  if (rlError) throw new Error(`Rate limiter failed: ${rlError.message}`);
  if (!allowed) return { error: "rateLimited" };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error || !data.user) return { error: "invalid" };

  const locale = await getLocale();
  const target = safeNext(parsed.data.next);
  if (target) redirect({ href: target, locale });

  const business = await getBusiness();
  const { data: roleRows } = await supabase.rpc("my_staff_roles");
  const roles = ((roleRows ?? []) as { business_id: string; role: AppRole }[])
    .filter((r) => r.business_id === business?.id)
    .map((r) => r.role);
  // Customer accounts (Phase 3) will land on /account; until then, home.
  redirect({ href: staffHome(roles) ?? "/", locale });
}

export async function logoutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect({ href: "/", locale: await getLocale() });
}
