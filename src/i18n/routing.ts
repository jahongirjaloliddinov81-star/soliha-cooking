import { defineRouting } from "next-intl/routing";

export const locales = ["uz", "ru"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "uz";

export const routing = defineRouting({
  locales,
  defaultLocale,
  // Uzbek (primary) lives at "/", Russian at "/ru/...".
  localePrefix: "as-needed",
  // The chosen language is remembered in the NEXT_LOCALE cookie (1 year).
  localeCookie: { maxAge: 60 * 60 * 24 * 365 },
  // Visitors are not auto-redirected by browser language: Uzbek is the default,
  // Russian is one click away in the header.
  localeDetection: false,
});

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}
