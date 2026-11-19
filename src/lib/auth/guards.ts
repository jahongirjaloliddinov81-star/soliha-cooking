import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { isSupabaseConfigured } from "@/config/env";
import { createClient } from "@/lib/supabase/server";
import { getBusiness } from "@/server/business";
import { can, type AppRole, type Capability } from "./permissions";

export type SessionUser = {
  id: string;
  email: string | null;
  fullName: string | null;
  roles: AppRole[];        // roles in the current business
  /** false for a brand-new customer who has not finished sign-up (/welcome) yet */
  onboarded: boolean;
};

/** Current signed-in user (verified on the server) with roles for this business. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Per-request: never prerender or cache anything that depends on the user.
  await connection();
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const business = await getBusiness();
  const [{ data: roleRows }, { data: profile }] = await Promise.all([
    supabase.rpc("my_staff_roles"),
    supabase.from("profiles").select("full_name, onboarded_at").eq("id", auth.user.id).maybeSingle(),
  ]);

  const roles = ((roleRows ?? []) as { business_id: string; role: AppRole }[])
    .filter((r) => r.business_id === business?.id)
    .map((r) => r.role);

  return {
    id: auth.user.id,
    email: auth.user.email ?? null,
    fullName: profile?.full_name ?? null,
    roles,
    onboarded: roles.length > 0 || !!profile?.onboarded_at,
  };
});

export class AuthorizationError extends Error {
  constructor(public readonly reason: "unauthenticated" | "forbidden") {
    super(reason === "unauthenticated" ? "Sign-in required" : "Permission denied");
    this.name = "AuthorizationError";
  }
}

/** PAGES: require any signed-in user (customer or staff). */
export async function requirePageUser(returnTo: string): Promise<SessionUser> {
  const locale = await getLocale();
  const user = await getSessionUser();
  if (!user) {
    redirect({ href: { pathname: "/login", query: { next: returnTo } }, locale });
    throw new AuthorizationError("unauthenticated");
  }
  return user;
}

/**
 * PAGES: require a capability. Not signed in → login page (then back here);
 * signed in without permission → /forbidden.
 */
export async function requirePageCapability(capability: Capability, returnTo: string): Promise<SessionUser> {
  const locale = await getLocale();
  const user = await getSessionUser();
  if (!user) {
    redirect({ href: { pathname: "/login", query: { next: returnTo } }, locale });
    throw new AuthorizationError("unauthenticated"); // unreachable; satisfies TS
  }
  if (!can(user.roles, capability)) {
    redirect({ href: "/forbidden", locale });
    throw new AuthorizationError("forbidden");
  }
  return user;
}

/**
 * SERVER ACTIONS & ROUTE HANDLERS: assert a capability or throw.
 * Call this at the top of EVERY privileged action — layouts do not protect actions.
 */
export async function assertCapability(capability: Capability): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AuthorizationError("unauthenticated");
  if (!can(user.roles, capability)) throw new AuthorizationError("forbidden");
  return user;
}
