import { ChevronRight, Clock, Info, Leaf, Scale, Snowflake, Users } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Reveal } from "@/components/motion/reveal";
import { Badge, Container, SectionHeading } from "@/components/ui/primitives";
import { effectivePrice } from "@/features/catalog/product-card";
import { FavoriteButton, Rating } from "@/features/catalog/product-bits";
import { ProductGrid } from "@/features/catalog/product-grid";
import { ProductGallery, ProductPurchase } from "@/features/catalog/product-purchase";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { tr } from "@/lib/i18n/text";
import { pageMetadata, productJsonLd } from "@/lib/seo";
import { getApprovedReviews, getProductBySlug, getRelatedProducts } from "@/server/catalog";
import { getFavoriteIds } from "@/server/favorites";

export async function generateMetadata({ params }: PageProps<"/[locale]/product/[slug]">): Promise<Metadata> {
  const { locale, slug } = (await params) as { locale: Locale; slug: string };
  const p = await getProductBySlug(slug);
  if (!p) return {};
  return pageMetadata({
    path: `/product/${p.slug}`,
    locale,
    title: tr(p.name, locale),
    description: p.short_description ? tr(p.short_description, locale) : undefined,
    image: imageUrl(p.images[0]?.storage_path),
  });
}

export default async function ProductPage({ params }: PageProps<"/[locale]/product/[slug]">) {
  const { locale, slug } = (await params) as { locale: Locale; slug: string };
  setRequestLocale(locale);
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  const t = await getTranslations("catalog");
  const ta = await getTranslations("allergens");
  const tc = await getTranslations("common");
  const [related, favorites, reviews] = await Promise.all([
    getRelatedProducts(product),
    getFavoriteIds(),
    getApprovedReviews({ productId: product.id, limit: 6 }),
  ]);
  const orderable = product.is_available && product.is_orderable_online && !(product.track_stock && (product.stock_quantity ?? 0) <= 0);
  const price = effectivePrice(product);
  const fmt = new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { dateStyle: "medium" });
  const prep = product.prep_time_minutes;
  const allergenKeys = ["gluten", "milk", "eggs", "nuts", "peanuts", "soy", "sesame", "fish"] as const;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd(product, locale, price.current)) }} />
      <Container className="py-8 sm:py-12">
        <nav aria-label="Breadcrumb" className="mb-8 flex flex-wrap items-center gap-1 text-sm text-muted">
          <Link href="/" className="hover:text-burgundy-600">{tc("home")}</Link>
          <ChevronRight className="size-4" aria-hidden />
          <Link href="/menu" className="hover:text-burgundy-600">{t("title")}</Link>
          {product.category && (
            <>
              <ChevronRight className="size-4" aria-hidden />
              <Link href={`/menu?category=${product.category.slug}`} className="hover:text-burgundy-600">{tr(product.category.name, locale)}</Link>
            </>
          )}
        </nav>

        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <ProductGallery product={product} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {product.is_new && <Badge tone="gold">{t("new")}</Badge>}
              {price.current < price.original && <Badge tone="burgundy">{t("discount")}</Badge>}
              {product.is_demo && <Badge>{tc("demoBadge")}</Badge>}
              <Badge tone={orderable ? "success" : "danger"}>{orderable ? t("available") : t("unavailable")}</Badge>
            </div>
            <div className="mt-4 flex items-start justify-between gap-4">
              <h1 className="font-display text-5xl font-semibold leading-tight">{tr(product.name, locale)}</h1>
              <FavoriteButton productId={product.id} initial={favorites.has(product.id)} className="mt-2 shrink-0 border border-border" />
            </div>
            <div className="mt-3"><Rating value={product.rating_avg} count={product.rating_count} size="md" /></div>
            {product.description && <p className="mt-5 text-lg leading-relaxed text-chocolate-600">{tr(product.description, locale)}</p>}
            {product.is_demo && <p className="mt-3 rounded-xl bg-cream p-3 text-sm text-chocolate-600">{tc("demoNotice")}</p>}

            <dl className="mt-7 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              {(product.weight_grams ?? null) != null && (
                <div className="rounded-2xl bg-white p-4 shadow-soft"><dt className="flex items-center gap-1.5 text-muted"><Scale className="size-4" aria-hidden />{t("weight")}</dt><dd className="mt-1 font-semibold">{(product.weight_grams! / 1000).toLocaleString(locale === "ru" ? "ru-RU" : "uz-UZ")} {t("kg")}</dd></div>
              )}
              {product.portions != null && (
                <div className="rounded-2xl bg-white p-4 shadow-soft"><dt className="flex items-center gap-1.5 text-muted"><Users className="size-4" aria-hidden />{t("portions")}</dt><dd className="mt-1 font-semibold">{product.portions}</dd></div>
              )}
              {prep != null && prep > 0 && (
                <div className="rounded-2xl bg-white p-4 shadow-soft"><dt className="flex items-center gap-1.5 text-muted"><Clock className="size-4" aria-hidden />{t("prepTime")}</dt><dd className="mt-1 font-semibold">{prep >= 1440 ? t("days", { n: Math.round(prep / 1440) }) : prep >= 60 ? t("hours", { n: Math.round(prep / 60) }) : t("minutes", { n: prep })}</dd></div>
              )}
            </dl>

            <div className="mt-8"><ProductPurchase product={product} orderable={orderable} /></div>

            <div className="mt-10 space-y-4">
              {product.ingredients && (
                <details className="group rounded-2xl border border-border bg-white p-5" open>
                  <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold"><Leaf className="size-4 text-gold-600" aria-hidden />{t("ingredients")}</summary>
                  <p className="mt-3 text-chocolate-600">{tr(product.ingredients, locale)}</p>
                </details>
              )}
              {product.allergens.length > 0 && (
                <details className="rounded-2xl border border-border bg-white p-5" open>
                  <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold"><Info className="size-4 text-gold-600" aria-hidden />{t("allergens")}</summary>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {product.allergens.map((a) => (
                      <Badge key={a} tone="warning">{(allergenKeys as readonly string[]).includes(a) ? ta(a as (typeof allergenKeys)[number]) : a}</Badge>
                    ))}
                  </div>
                </details>
              )}
              {product.storage_info && (
                <details className="rounded-2xl border border-border bg-white p-5">
                  <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold"><Snowflake className="size-4 text-gold-600" aria-hidden />{t("storage")}</summary>
                  <p className="mt-3 text-chocolate-600">{tr(product.storage_info, locale)}</p>
                </details>
              )}
            </div>
          </div>
        </div>

        {reviews.length > 0 && (
          <section className="mt-20">
            <h2 className="font-display text-3xl font-semibold">{t("reviews")}</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {reviews.map((r) => (
                <div key={r.id} className="rounded-2xl bg-white p-5 shadow-soft">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">{r.author_name}</p>
                    <span className="text-sm text-gold-700">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
                  </div>
                  {r.body && <p className="mt-2 text-chocolate-600">{r.body}</p>}
                  <p className="mt-2 text-xs text-muted">{fmt.format(new Date(r.created_at))}{r.is_demo ? ` · ${tc("demoBadge")}` : ""}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {related.length > 0 && (
          <section className="mt-20">
            <Reveal><SectionHeading align="left" title={t("related")} /></Reveal>
            <div className="mt-8"><ProductGrid products={related} favorites={favorites} /></div>
          </section>
        )}
      </Container>
    </>
  );
}
