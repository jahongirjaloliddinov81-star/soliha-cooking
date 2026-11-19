import { ArrowRight } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { Reveal } from "@/components/motion/reveal";
import { buttonClasses } from "@/components/ui/button";
import { Container, SectionHeading } from "@/components/ui/primitives";
import { ProductGrid } from "@/features/catalog/product-grid";
import { Hero } from "@/features/home/hero";
import { CategoryGrid, CustomCakePromo, GalleryStrip, LocationSection, PromoBanners, Testimonials, WhyUs } from "@/features/home/sections";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { tr } from "@/lib/i18n/text";
import { localBusinessJsonLd } from "@/lib/seo";
import { getBusiness } from "@/server/business";
import { getApprovedReviews, getCategories, getContent, getGallery, getProducts, getPromotions } from "@/server/catalog";
import { getFavoriteIds } from "@/server/favorites";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const business = await getBusiness();

  if (!business) {
    return (
      <Container className="py-24 text-center">
        <h1 className="font-display text-6xl font-semibold">TORTlar olami!</h1>
        <p className="mt-6 rounded-xl bg-amber-50 p-4 text-amber-800">Supabase is not configured yet — see README → “Setup”.</p>
      </Container>
    );
  }

  const [content, categories, popular, gallery, reviews, promos, favorites] = await Promise.all([
    getContent(),
    getCategories(),
    getProducts({ sort: "popular", limit: 8 }),
    getGallery({ homeOnly: true }),
    getApprovedReviews({ limit: 8 }),
    getPromotions("home_banner"),
    getFavoriteIds(),
  ]);
  const s = business.settings;
  const heroImage = imageUrl(content["home.hero.image"]?.uz) ?? imageUrl(popular[0]?.images[0]?.storage_path);
  const customImage = imageUrl(content["home.custom_cake.image"]?.uz) ?? imageUrl(gallery.images[0]?.storage_path, "gallery");

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessJsonLd(business, locale)) }} />
      <Hero
        title={content["home.hero.title"] ? tr(content["home.hero.title"], locale) : t("heroTitle")}
        subtitle={content["home.hero.subtitle"] ? tr(content["home.hero.subtitle"], locale) : t("slogan")}
        since={s.established_year ?? 2020}
        image={heroImage}
        isDemoImage={!!heroImage?.includes("unsplash.com")}
        logo={s.logo_url ? <Logo src={s.logo_url} className="h-20" priority /> : null}
      />
      <PromoBanners promos={promos} />
      <CategoryGrid categories={categories} />

      <section className="pb-20 sm:pb-28">
        <Container>
          <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
            <Reveal>
              <SectionHeading align="left" eyebrow={t("popularEyebrow")} title={t("popularTitle")} />
            </Reveal>
            <Link href="/menu?sort=popular" className={buttonClasses("outline", "md")}>
              {t("popularCta")} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <ProductGrid products={popular} favorites={favorites} />
        </Container>
      </section>

      <WhyUs />
      <CustomCakePromo
        title={content["home.custom_cake.title"] ? tr(content["home.custom_cake.title"], locale) : t("customTitle")}
        image={customImage}
      />
      <GalleryStrip images={gallery.images} />
      <Testimonials reviews={reviews} />
      <LocationSection business={business} />
    </>
  );
}
