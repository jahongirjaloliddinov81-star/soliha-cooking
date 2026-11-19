import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/identity";
import { createClient } from "@/lib/supabase/server";

/** Google sign-in returns here (OAuth PKCE): exchange the one-time code for a session. */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next")) ?? "/account";
  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      // Brand-new customer: choose a name and @username first (staff are never sent there).
      const [{ data: profile }, { data: roles }] = await Promise.all([
        supabase.from("profiles").select("onboarded_at").eq("id", data.user.id).maybeSingle(),
        supabase.rpc("my_staff_roles"),
      ]);
      if (!profile?.onboarded_at && !(roles ?? []).length) {
        const prefix = next === "/ru" || next.startsWith("/ru/") ? "/ru" : "";
        const target = new URL(`${prefix}/welcome`, url.origin);
        target.searchParams.set("next", prefix ? next.slice(3) || "/account" : next);
        return NextResponse.redirect(target);
      }
      return NextResponse.redirect(new URL(next, url.origin));
    }
  }
  return NextResponse.redirect(new URL("/login?error=google", url.origin));
}
