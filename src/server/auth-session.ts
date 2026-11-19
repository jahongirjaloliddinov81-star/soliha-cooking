import "server-only";
import { phoneEmail } from "@/lib/auth/identity";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Account for a phone number that has been PROVEN (Telegram login code or a
 * shared Telegram contact). Phone accounts use a private placeholder address.
 * Returns the profile id.
 */
export async function findOrCreatePhoneUser(phone: string, locale: "uz" | "ru"): Promise<{ userId: string; email: string } | null> {
  const db = createAdminClient();
  const email = phoneEmail(phone);
  const { data: profile } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
  if (profile) return { userId: profile.id, email };
  const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { phone, locale } });
  if (data?.user) return { userId: data.user.id, email };
  if (error && /already|registered|exists/i.test(error.message)) {
    const { data: again } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
    return again ? { userId: again.id, email } : null;
  }
  return null;
}

/** Create a website session (cookies) for a user whose identity the server has already verified. No password involved. */
export async function startSessionFor(email: string): Promise<boolean> {
  const db = createAdminClient();
  const { data: link, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = link?.properties?.hashed_token;
  if (error || !tokenHash) return false;
  const supabase = await createClient();
  const { error: otpError } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
  return !otpError;
}
