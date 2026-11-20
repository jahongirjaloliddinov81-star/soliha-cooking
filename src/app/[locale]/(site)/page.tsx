import { getTranslations, setRequestLocale } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { Container } from "@/components/ui/primitives";
import { LocationSection } from "@/features/home/sections";
import { PromoCarousel } from "@/features/home/promo-carousel";
import { BrandStatement, CategoryTiles, CustomCakeBand, DuoPromos, HomeHero, NewsPreview, ProductShelf, ReviewsStrip, Sheet, TelegramPromo } from "@/features/home/v2";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { tr } from "@/lib/i18n/text";
import { localBusinessJsonLd, websiteJsonLd } from "@/lib/seo";
import { getBusiness } from "@/server/business";
import { getApprovedReviews, getCategories, getContent, getGallery, getProducts, getPromotions } from "@/server/catalog";
import { getNews } from "@/server/content";
import { getFavoriteIds } from "@/server/favorites";
import { botLink } from "@/server/telegram/bot-link";

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const business = await getBusiness();

  if (!business) {
    return (
      <Container className="py-24 text-center">
        <h1 className="font-display text-6xl font-black">TORTLAR OLAMI!</h1>
        <p className="mt-6 rounded-xl bg-amber-50 p-4 text-amber-800">Supabase is not configured yet — see README → “Setup”.</p>
      </Container>
    );
  }

  const [content, categories, popular, fresh, gallery, reviews, promos, favorites, news, bot] = await Promise.all([
    getContent(),
    getCategories(),
    getProducts({ sort: "popular", limit: 8 }),
    getProducts({ isNew: true, sort: "new", limit: 8 }),
    getGallery({ homeOnly: true }),
    getApprovedReviews({ limit: 8 }),
    getPromotions("home_banner"),
    getFavoriteIds(),
    getNews(undefined, 3),
    botLink(),
  ]);
  const s = business.settings;
  const heroImage = imageUrl(content["home.hero.image"]?.uz) ?? imageUrl(popular[0]?.images[0]?.storage_path);
  const customImage = imageUrl(content["home.custom_cake.image"]?.uz) ?? imageUrl(gallery.images[0]?.storage_path, "gallery") ?? imageUrl((popular[1] ?? popular[0])?.images[0]?.storage_path);
  const slides = promos.map((p) => ({ id: p.id, title: tr(p.title, locale), subtitle: p.subtitle ? tr(p.subtitle, locale) : null, image: imageUrl(p.image_path, "brand"), href: p.link_url, demo: p.is_demo }));

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([localBusinessJsonLd(business, locale), websiteJsonLd(business.name, locale)]) }} />
      <HomeHero
        title={content["home.hero.title"] ? tr(content["home.hero.title"], locale) : t("heroTitle")}
        subtitle={content["home.hero.subtitle"] ? tr(content["home.hero.subtitle"], locale) : t("slogan")}
        since={s.established_year}
        image={heroImage}
        logo={s.logo_url ? <Logo src={s.logo_url} className="size-20 sm:size-24" /> : null}
      />
      {slides.length > 0 && (
        <Sheet inner="p-3 sm:p-3 lg:p-3">
          <PromoCarousel slides={slides} />
        </Sheet>
      )}
      <BrandStatement />
      <CategoryTiles categories={categories} />
      <ProductShelf eyebrow={t("newEyebrow")} a={t("newA")} b={t("newB")} href="/menu?new=1" cta={t("seeAll")} products={fresh} favorites={favorites} />
      <ProductShelf eyebrow={t("popularEyebrow")} a={t("popularA")} b={t("popularB")} href="/menu?sort=popular" cta={t("popularCta")} products={popular} favorites={favorites} />
      <CustomCakeBand title={content["home.custom_cake.title"] ? tr(content["home.custom_cake.title"], locale) : t("customTitle")} image={customImage} />
      <TelegramPromo bot={bot} />
      <NewsPreview posts={news} />
      <DuoPromos />
      <ReviewsStrip reviews={reviews} />
      <LocationSection business={business} />
    </>
  );
}
