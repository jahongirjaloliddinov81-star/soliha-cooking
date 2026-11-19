import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { Container, Skeleton } from "@/components/ui/primitives";
import { CatalogFilters } from "@/features/catalog/catalog-filters";
import { ProductGrid } from "@/features/catalog/product-grid";
import type { Locale } from "@/i18n/routing";
import { tr } from "@/lib/i18n/text";
import { pageMetadata } from "@/lib/seo";
import { getCategories, getProducts, type ProductFilters } from "@/server/catalog";
import { getFavoriteIds } from "@/server/favorites";

export async function generateMetadata({ params }: PageProps<"/[locale]/menu">): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: "catalog" });
  return pageMetadata({ path: "/menu", locale, title: t("title"), description: t("lead") });
}

const SORTS = ["popular", "new", "price_asc", "price_desc", "rating"] as const;

export default async function MenuPage({ params, searchParams }: PageProps<"/[locale]/menu">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations("catalog");
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const num = (k: string) => {
    const v = Number(one(k));
    return Number.isFinite(v) && v > 0 ? v : undefined;
  };
  const sort = one("sort");
  const filters: ProductFilters = {
    q: one("q")?.slice(0, 60),
    category: one("category"),
    min: num("min"),
    max: num("max"),
    sort: SORTS.includes(sort as (typeof SORTS)[number]) ? (sort as ProductFilters["sort"]) : undefined,
    available: one("available") === "1",
    discounted: one("discounted") === "1",
    isNew: one("new") === "1",
  };
  const [categories, products, favorites] = await Promise.all([getCategories(), getProducts(filters), getFavoriteIds()]);
  const activeCat = categories.find((c) => c.slug === filters.category);

  return (
    <Container className="py-12 sm:py-16">
      <header className="mb-10 max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-600">{t("eyebrow")}</p>
        <h1 className="mt-3 font-display text-5xl font-semibold sm:text-6xl">{activeCat ? tr(activeCat.name, locale) : t("title")}</h1>
        <p className="mt-3 text-lg text-muted">{activeCat?.description ? tr(activeCat.description, locale) : t("lead")}</p>
      </header>
      <Suspense fallback={<Skeleton className="h-28" />}>
        <CatalogFilters categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} />
      </Suspense>
      <p className="mb-6 mt-8 text-sm text-muted" aria-live="polite">{t("resultCount", { count: products.length })}</p>
      <ProductGrid products={products} favorites={favorites} />
    </Container>
  );
}
