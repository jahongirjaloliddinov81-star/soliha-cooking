"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { tr, type I18nText } from "@/lib/i18n/text";
import { cn } from "@/lib/utils";
import { searchSuggestions } from "@/server/actions/search";

type Cat = { slug: string; name: I18nText };

export function CatalogFilters({ categories }: { categories: Cat[] }) {
  const t = useTranslations("catalog");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [suggest, setSuggest] = useState<{ slug: string; name: I18nText; image: string | null }[]>([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [min, setMin] = useState(sp.get("min") ?? "");
  const [max, setMax] = useState(sp.get("max") ?? "");
  const [panel, setPanel] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  function update(patch: Record<string, string | null>) {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v == null || v === "") next.delete(k);
      else next.set(k, v);
    }
    start(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  }

  useEffect(() => {
    if (q.trim().length < 2) return;
    const id = setTimeout(async () => setSuggest(await searchSuggestions(q)), 220);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setShowSuggest(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const active = sp.get("category") ?? "";
  const toggles = [
    { key: "available", label: t("filterAvailable") },
    { key: "discounted", label: t("filterDiscounted") },
    { key: "new", label: t("filterNew") },
  ] as const;

  return (
    <div className={cn("space-y-5 transition-opacity", pending && "opacity-70")}>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div ref={boxRef} className="relative flex-1">
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              setShowSuggest(false);
              update({ q: q.trim() || null });
            }}
          >
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-chocolate-400" aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setShowSuggest(true);
              }}
              onFocus={() => setShowSuggest(true)}
              placeholder={t("searchPlaceholder")}
              aria-label={t("searchPlaceholder")}
              maxLength={60}
              className="h-13 w-full rounded-pill border border-border bg-white pl-12 pr-28 text-[0.95rem] shadow-soft focus:border-gold-500 focus:outline-none focus:ring-4 focus:ring-gold-500/15"
            />
            <button type="submit" className="absolute right-1.5 top-1/2 h-10 -translate-y-1/2 rounded-pill bg-burgundy-600 px-5 text-sm font-semibold text-white hover:bg-burgundy-700">
              {t("search")}
            </button>
          </form>
          {showSuggest && q.trim().length >= 2 && suggest.length > 0 && (
            <ul className="absolute inset-x-0 top-14 z-30 overflow-hidden rounded-2xl border border-border bg-white shadow-lift" role="listbox">
              {suggest.map((s) => {
                const img = imageUrl(s.image);
                return (
                  <li key={s.slug} role="option" aria-selected={false}>
                    <Link href={`/product/${s.slug}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-cream">
                      <span className="relative size-10 shrink-0 overflow-hidden rounded-lg bg-cream">
                        {img && <Image src={img} alt="" fill sizes="40px" className="object-cover" />}
                      </span>
                      <span className="text-sm font-semibold">{tr(s.name, locale)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="flex gap-2">
          <select
            value={sp.get("sort") ?? ""}
            onChange={(e) => update({ sort: e.target.value || null })}
            aria-label={t("sortLabel")}
            className="h-13 rounded-pill border border-border bg-white px-5 text-sm font-semibold shadow-soft focus:border-gold-500 focus:outline-none"
          >
            <option value="">{t("sortDefault")}</option>
            <option value="popular">{t("sortPopular")}</option>
            <option value="new">{t("sortNew")}</option>
            <option value="price_asc">{t("sortPriceAsc")}</option>
            <option value="price_desc">{t("sortPriceDesc")}</option>
            <option value="rating">{t("sortRating")}</option>
          </select>
          <button
            type="button"
            onClick={() => setPanel((p) => !p)}
            aria-expanded={panel}
            className="inline-flex h-13 items-center gap-2 rounded-pill border border-border bg-white px-5 text-sm font-semibold shadow-soft hover:border-gold-500"
          >
            <SlidersHorizontal className="size-4" aria-hidden /> {t("filters")}
          </button>
        </div>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        <button
          type="button"
          onClick={() => update({ category: null })}
          className={cn("shrink-0 rounded-pill px-4 py-2 text-sm font-semibold transition-colors", !active ? "bg-chocolate-900 text-white" : "bg-white text-chocolate-700 shadow-soft hover:text-burgundy-600")}
        >
          {t("allCategories")}
        </button>
        {categories.map((c) => (
          <button
            key={c.slug}
            type="button"
            onClick={() => update({ category: c.slug })}
            aria-pressed={active === c.slug}
            className={cn("shrink-0 rounded-pill px-4 py-2 text-sm font-semibold transition-colors", active === c.slug ? "bg-chocolate-900 text-white" : "bg-white text-chocolate-700 shadow-soft hover:text-burgundy-600")}
          >
            {tr(c.name, locale)}
          </button>
        ))}
      </div>

      {panel && (
        <div className="grid gap-4 rounded-[var(--radius-card)] border border-border bg-white p-5 shadow-soft md:grid-cols-[1fr_auto] md:items-end">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm font-semibold">
              {t("priceFrom")}
              <input inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))} className="mt-1 block h-11 w-36 rounded-xl border border-border px-3" />
            </label>
            <label className="text-sm font-semibold">
              {t("priceTo")}
              <input inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} className="mt-1 block h-11 w-36 rounded-xl border border-border px-3" />
            </label>
            <button type="button" onClick={() => update({ min: min || null, max: max || null })} className="h-11 rounded-xl bg-chocolate-900 px-5 text-sm font-semibold text-white">
              {t("apply")}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {toggles.map((x) => {
              const on = sp.get(x.key) === "1";
              return (
                <button
                  key={x.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => update({ [x.key]: on ? null : "1" })}
                  className={cn("rounded-pill border px-4 py-2 text-sm font-semibold", on ? "border-burgundy-600 bg-burgundy-50 text-burgundy-700" : "border-border hover:border-gold-500")}
                >
                  {x.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {[...sp.keys()].length > 0 && (
        <button type="button" onClick={() => { setQ(""); setMin(""); setMax(""); start(() => router.replace(pathname, { scroll: false })); }} className="inline-flex items-center gap-1 text-sm font-semibold text-burgundy-600 hover:underline">
          <X className="size-4" aria-hidden /> {t("clearFilters")}
        </button>
      )}
    </div>
  );
}
