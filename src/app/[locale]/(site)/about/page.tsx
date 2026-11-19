import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Reveal } from "@/components/motion/reveal";
import { buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/primitives";
import { WhyUs } from "@/features/home/sections";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { tr } from "@/lib/i18n/text";
import { pageMetadata } from "@/lib/seo";
import { getBusiness } from "@/server/business";
import { getContent, getGallery } from "@/server/catalog";

export async function generateMetadata({ params }: PageProps<"/[locale]/about">): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: "about" });
  return pageMetadata({ path: "/about", locale, title: t("title"), description: t("lead") });
}

/** About page — text is editable in Admin → Content ("about.body"). */
export default async function AboutPage({ params }: PageProps<"/[locale]/about">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("about");
  const [business, content, gallery] = await Promise.all([getBusiness(), getContent(), getGallery({ homeOnly: true })]);
  const body = content["about.body"] ? tr(content["about.body"], locale) : t("defaultBody", { year: business?.settings.established_year ?? 2020 });
  const img = imageUrl(gallery.images[1]?.storage_path ?? gallery.images[0]?.storage_path, "gallery");
  return (
    <>
      <Container className="grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-2">
        <Reveal>
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold-600">{t("eyebrow")}</p>
          <h1 className="mt-3 font-display text-6xl font-semibold">{t("title")}</h1>
          <div className="mt-6 space-y-4 whitespace-pre-line text-lg leading-relaxed text-chocolate-600">{body}</div>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/menu" className={buttonClasses("primary", "lg")}>{t("ctaMenu")}</Link>
            <Link href="/contact" className={buttonClasses("outline", "lg")}>{t("ctaContact")}</Link>
          </div>
        </Reveal>
        {img && (
          <Reveal delay={0.1}>
            <div className="relative aspect-[4/5] overflow-hidden rounded-[3rem] shadow-lift">
              <Image src={img} alt="" fill sizes="(min-width:1024px) 50vw, 100vw" className="object-cover" />
            </div>
          </Reveal>
        )}
      </Container>
      <WhyUs />
    </>
  );
}
