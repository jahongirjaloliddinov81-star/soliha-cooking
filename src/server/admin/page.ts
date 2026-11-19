import "server-only";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import type { Locale } from "@/i18n/routing";
import { requirePageCapability } from "@/lib/auth/guards";
import type { Capability } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { getBusiness } from "@/server/business";

/** Common setup for every staff page: locale, server-side capability gate, business, RLS client. */
export async function staffPage(params: Promise<unknown>, capability: Capability, path: string) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const user = await requirePageCapability(capability, path);
  const business = await getBusiness();
  if (!business) notFound();
  const db = await createClient();
  const t = await getTranslations("a");
  return { locale, user, business, db, t };
}

const TZ = "Asia/Tashkent";
const L = (l: Locale) => (l === "ru" ? "ru-RU" : "uz-UZ");

export function fmtDateTime(iso: string | null | undefined, locale: Locale) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(L(locale), { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}
export function fmtTime(iso: string | null | undefined, locale: Locale) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(L(locale), { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}
export function fmtDay(iso: string, locale: Locale) {
  return new Intl.DateTimeFormat(L(locale), { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
}
/** "YYYY-MM-DDTHH:mm" in Tashkent time, for <input type="datetime-local">. */
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 5 * 3600e3);
  return d.toISOString().slice(0, 16);
}
/** Today's date in Tashkent as YYYY-MM-DD. */
export function todayTashkent() {
  return new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
}
export function dayRange(day: string, days = 1) {
  const start = new Date(`${day}T00:00:00+05:00`);
  return { from: start.toISOString(), to: new Date(start.getTime() + days * 864e5).toISOString() };
}

export const PAGE_SIZE = 30;
export function pageOf(sp: Record<string, string | string[] | undefined>) {
  const p = Math.max(1, Number(sp.page) || 1);
  return { page: p, from: (p - 1) * PAGE_SIZE, to: p * PAGE_SIZE - 1 };
}
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
/** Escape user search text for PostgREST ilike/or filters. */
export const likeSafe = (s: string) => s.replace(/[%_,().*\\]/g, " ").trim().slice(0, 60);
