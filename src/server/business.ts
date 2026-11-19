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
  working_hours: WorkingHours;
  enabled_locales: string[];
  ordering_enabled: boolean;
  delivery_enabled: boolean;
  pickup_enabled: boolean;
  min_order_amount: number;
  free_delivery_threshold: number | null;
  default_prep_minutes: number;
  delivery_hours: WorkingHours;
  payment_cash_enabled: boolean;
  payment_card_on_delivery_enabled: boolean;
  payment_online_enabled: boolean;
  tax_rate_percent: number;
  prices_include_tax: boolean;
  reservations_enabled: boolean;
  table_selection_enabled: boolean;
  reservation_slot_minutes: number;
  reservation_default_duration_minutes: number;
  reservation_max_guests: number;
  custom_cakes_enabled: boolean;
  custom_cake_min_lead_hours: number;
  kitchen_urgent_minutes: number;
  telegram_notifications_enabled: boolean;
  sms_notifications_enabled: boolean;
  google_analytics_id: string | null;
};

export type DayHours = { open?: string; close?: string; closed?: boolean };
export type WorkingHours = Partial<Record<"mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun", DayHours>>;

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
