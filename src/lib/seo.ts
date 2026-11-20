import type { Metadata } from "next";
import { publicEnv } from "@/config/env";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { tr } from "@/lib/i18n/text";
import type { Business } from "@/server/business";
import type { Product } from "@/server/catalog";

/** Absolute URL for a locale-aware path (uz has no prefix). */
export function localeUrl(path: string, locale: Locale) {
  const p = path === "/" ? "" : path;
  return `${publicEnv.siteUrl}${locale === "uz" ? "" : `/${locale}`}${p}` || publicEnv.siteUrl;
}

/** Canonical + hreflang alternates + Open Graph for a page. */
export function pageMetadata(opts: {
  path: string;
  locale: Locale;
  title: string;
  description?: string;
  image?: string | null;
  noindex?: boolean;
}): Metadata {
  const url = localeUrl(opts.path, opts.locale);
  return {
    title: opts.title,
    description: opts.description,
    alternates: {
      canonical: url,
      languages: { uz: localeUrl(opts.path, "uz"), ru: localeUrl(opts.path, "ru"), "x-default": localeUrl(opts.path, "uz") },
    },
    openGraph: {
      title: opts.title,
      description: opts.description,
      url,
      type: "website",
      locale: opts.locale === "ru" ? "ru_RU" : "uz_UZ",
      ...(opts.image ? { images: [{ url: opts.image, width: 1200, height: 630 }] } : {}),
    },
    twitter: { card: opts.image ? "summary_large_image" : "summary", title: opts.title, description: opts.description },
    ...(opts.noindex ? { robots: { index: false, follow: false } } : {}),
  };
}

const DAY_MAP = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" } as const;

export function localBusinessJsonLd(b: Business, locale: Locale) {
  const s = b.settings;
  const hours = Object.entries(s.working_hours ?? {})
    .filter(([, h]) => h && !h.closed && h.open && h.close)
    .map(([d, h]) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: DAY_MAP[d as keyof typeof DAY_MAP], opens: h!.open, closes: h!.close }));
  const abs = (u: string | null) => (u && u.startsWith("/") ? `${publicEnv.siteUrl}${u}` : u);
  const logo = s.logo_url ? `${publicEnv.siteUrl}/brand/logo-square.jpg` : undefined;
  return {
    "@context": "https://schema.org",
    "@type": "Bakery",
    "@id": `${publicEnv.siteUrl}/#business`,
    name: b.name,
    url: localeUrl("/", locale),
    telephone: s.phones[0],
    logo,
    image: logo ?? (s.logo_url ? abs(imageUrl(s.logo_url, "brand")) : undefined),
    servesCuisine: "Desserts",
    priceRange: "$$",
    address: s.address
      ? { "@type": "PostalAddress", streetAddress: tr(s.address, locale), addressLocality: "Uchqo'rg'on", addressRegion: "Namangan", addressCountry: "UZ" }
      : undefined,
    geo: s.latitude != null ? { "@type": "GeoCoordinates", latitude: s.latitude, longitude: s.longitude } : undefined,
    sameAs: [s.instagram_url, s.telegram_channel_url].filter(Boolean),
    openingHoursSpecification: hours.length ? hours : undefined,
    foundingDate: s.established_year ? String(s.established_year) : undefined,
  };
}

export function productJsonLd(p: Product, locale: Locale, price: number) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: tr(p.name, locale),
    description: p.description ? tr(p.description, locale) : p.short_description ? tr(p.short_description, locale) : undefined,
    image: p.images.map((i) => imageUrl(i.storage_path)).filter(Boolean),
    sku: p.slug,
    brand: { "@type": "Brand", name: "SOLIHA COOKING" },
    offers: {
      "@type": "Offer",
      priceCurrency: "UZS",
      price,
      availability: p.is_available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: localeUrl(`/product/${p.slug}`, locale),
    },
    ...(p.rating_count > 0 && p.rating_avg
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: p.rating_avg, reviewCount: p.rating_count } }
      : {}),
  };
}

/** WebSite entity: tells Google the site name to show next to the logo in results. */
export function websiteJsonLd(name: string, locale: Locale) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${publicEnv.siteUrl}/#website`,
    name,
    alternateName: ["SOLIHACOOKING", "Soliha Cooking", "solihacooking.uz"],
    url: localeUrl("/", locale),
    inLanguage: locale === "ru" ? "ru-RU" : "uz-UZ",
    publisher: { "@id": `${publicEnv.siteUrl}/#business` },
  };
}
