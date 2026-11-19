import "server-only";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

/** Returns true when the action is allowed (fixed window, stored in Postgres). */
export async function rateLimit(scope: string, max: number, windowSeconds: number, extra = "") {
  const key = `${scope}:${await clientIp()}${extra ? `:${extra}` : ""}`;
  const { data, error } = await createAdminClient().rpc("hit_rate_limit", {
    p_key: key,
    p_max: max,
    p_window_seconds: windowSeconds,
  });
  if (error) throw new Error(`Rate limiter failed: ${error.message}`);
  return data === true;
}
