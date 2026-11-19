import "server-only";
import { isSupabaseConfigured, publicEnv } from "@/config/env";

/** Is Google sign-in switched on in Supabase (Authentication → Providers)? Checked every 5 minutes. */
export async function googleLoginEnabled() {
  if (!isSupabaseConfigured()) return false;
  try {
    const res = await fetch(`${publicEnv.supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: publicEnv.supabasePublishableKey },
      next: { revalidate: 300 },
    });
    const json = (await res.json()) as { external?: { google?: boolean } };
    return !!json.external?.google;
  } catch {
    return false;
  }
}
