import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/config/env";
import { serverEnv } from "@/config/server-env";

/**
 * Service-role client: BYPASSES Row Level Security.
 * Use only in trusted server code after doing your own authorisation checks
 * (checkout, Telegram webhook, notification worker, private uploads).
 * Never import from client components.
 */
export function createAdminClient() {
  if (!publicEnv.supabaseUrl || !serverEnv.supabaseSecretKey) {
    throw new Error("Supabase service credentials are missing (SUPABASE_SECRET_KEY).");
  }
  return createClient(publicEnv.supabaseUrl, serverEnv.supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
