import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { LayoutGrid } from "lucide-react";
import Image from "next/image";
import { PageShell } from "@/components/layout/page-shell";
import { Skeleton } from "@/components/ui/primitives";
import { Link } from "@/i18n/navigation";
import { imageUrl } from "@/lib/images";
import { cn } from "@/lib/utils";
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

  const title = activeCat ? tr(activeCat.name, locale) : t("title");
  const words = title.split(" ");
  const tail = words.length > 1 ? words.pop() : undefined;

  return (
    <PageShell
      crumbs={activeCat ? [{ href: "/menu", label: t("title") }, { label: title }] : [{ label: t("title") }]}
      a={words.join(" ")}
      b={tail}
      lead={activeCat?.description ? tr(activeCat.description, locale) : t("lead")}
    >
      <div className="grid gap-8 lg:grid-cols-[17rem_1fr]">
        <aside className="hidden lg:block" aria-label={t("categoriesLabel")}>
          <nav className="sticky top-24 space-y-1.5 rounded-[1.5rem] bg-blush-50 p-3">
            <Link
              href="/menu"
              aria-current={!activeCat ? "page" : undefined}
              className={cn("flex items-center gap-3 rounded-2xl p-2 pr-3 text-sm font-bold transition-colors", !activeCat ? "bg-gold-500" : "hover:bg-white")}
            >
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-white"><LayoutGrid className="size-5 text-gold-700" aria-hidden /></span>
              {t("allCategories")}
            </Link>
            {categories.map((c) => {
              const img = imageUrl(c.image_path);
              const on = activeCat?.id === c.id;
              return (
                <Link
                  key={c.id}
                  href={`/menu?category=${c.slug}`}
                  aria-current={on ? "page" : undefined}
                  className={cn("flex items-center gap-3 rounded-2xl p-2 pr-3 text-sm font-bold transition-colors", on ? "bg-gold-500" : "hover:bg-white")}
                >
                  <span className="relative size-11 shrink-0 overflow-hidden rounded-xl bg-white">
                    {img && <Image src={img} alt="" fill sizes="44px" className="object-cover" />}
                  </span>
                  <span className="line-clamp-2 leading-tight">{tr(c.name, locale)}</span>
                </Link>
              );
            })}
          </nav>
        </aside>
        <div className="min-w-0">
          <Suspense fallback={<Skeleton className="h-28" />}>
            <CatalogFilters sidebar categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} />
          </Suspense>
          <p className="mb-5 mt-6 text-sm font-semibold text-chocolate-400" aria-live="polite">{t("resultCount", { count: products.length })}</p>
          <ProductGrid products={products} favorites={favorites} cols="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 2xl:grid-cols-4" />
        </div>
      </div>
    </PageShell>
  );
}
