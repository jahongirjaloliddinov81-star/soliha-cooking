/**
 * Environment access in one place.
 * Public values (NEXT_PUBLIC_*) are safe in the browser.
 * Server-only secrets are read through serverEnv() which must never be
 * imported into client components.
 */

export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  businessSlug: process.env.NEXT_PUBLIC_BUSINESS_SLUG ?? "soliha-cooking",
  /** Development-only demo mode: shows demo data controls. Ignored in production. */
  demoMode: process.env.NEXT_PUBLIC_DEMO_MODE === "true" && process.env.NODE_ENV !== "production",
} as const;

export function isSupabaseConfigured(): boolean {
  return Boolean(publicEnv.supabaseUrl && publicEnv.supabasePublishableKey);
}
