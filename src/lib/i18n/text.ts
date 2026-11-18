import type { Locale } from "@/i18n/routing";

/** Translatable text as stored in the database: {"uz": "...", "ru": "..."} */
export type I18nText = { uz: string; ru?: string | null };

/**
 * Pick the right language from a database i18n field.
 * Falls back to Uzbek (the required language) when a Russian value is missing.
 */
export function tr(value: I18nText | null | undefined, locale: Locale): string {
  if (!value) return "";
  return (locale === "ru" ? value.ru : value.uz)?.trim() || value.uz || "";
}

const uzsFormatter = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

/** 450000 → "450 000 so'm" / "450 000 сум" */
export function formatMoney(amount: number, locale: Locale): string {
  const n = uzsFormatter.format(amount).replace(/ /g, " ");
  return locale === "ru" ? `${n} сум` : `${n} so'm`;
}
