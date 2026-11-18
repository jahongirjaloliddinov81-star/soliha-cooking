import "server-only";
import { cache } from "react";
import { isSupabaseConfigured, publicEnv } from "@/config/env";
import type { I18nText } from "@/lib/i18n/text";
import { createClient } from "@/lib/supabase/server";

export type BusinessSettings = {
  logo_url: string | null;
  tagline: I18nText | null;
  established_year: number | null;
  address: I18nText | null;
  phones: string[];
  email: string | null;
  instagram_url: string | null;
  telegram_channel_url: string | null;
  telegram_admin_username: string | null;
  map_url: string | null;
  latitude: number | null;
  longitude: number | null;
  working_hours: Record<string, { open?: string; close?: string; closed?: boolean }>;
  delivery_enabled: boolean;
  pickup_enabled: boolean;
};

export type Business = {
  id: string;
  slug: string;
  name: string;
  number_prefix: string;
  settings: BusinessSettings;
};

/**
 * The tenant this deployment serves (NEXT_PUBLIC_BUSINESS_SLUG).
 * Returns null only when Supabase is not configured yet (first-run setup);
 * real database errors are thrown so they surface instead of being hidden.
 */
export const getBusiness = cache(async (): Promise<Business | null> => {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("businesses")
    .select("id, slug, name, number_prefix, settings:business_settings(*)")
    .eq("slug", publicEnv.businessSlug)
    .single();
  if (error) throw new Error(`Could not load business "${publicEnv.businessSlug}": ${error.message}`);
  return data as unknown as Business;
});
