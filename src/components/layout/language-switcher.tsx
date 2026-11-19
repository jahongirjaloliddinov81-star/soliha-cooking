"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { locales, type Locale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/** UZ | RU switcher. Keeps the current page; the choice is stored in a cookie. */
export function LanguageSwitcher({ tone = "dark", className }: { tone?: "dark" | "light"; className?: string }) {
  const t = useTranslations("common");
  const current = useLocale() as Locale;
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  function switchTo(locale: Locale) {
    if (locale === current) return;
    startTransition(() => {
      const query = window.location.search;
      router.replace(`${pathname}${query}`, { locale, scroll: false });
    });
  }

  return (
    <div
      role="group"
      aria-label={t("language")}
      className={cn(
        "inline-flex items-center rounded-pill p-0.5 text-xs font-bold",
        tone === "light" ? "bg-white/10 text-white" : "h-11 bg-beige p-1 text-chocolate-700",
        pending && "opacity-60",
        className,
      )}
    >
      {locales.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => switchTo(l)}
          aria-pressed={l === current}
          lang={l}
          className={cn(
            "min-w-10 h-full rounded-pill px-3 py-1.5 uppercase tracking-wider transition-colors",
            l === current
              ? tone === "light"
                ? "bg-white text-chocolate-900"
                : "bg-chocolate-900 text-white"
              : "hover:text-gold-500",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
