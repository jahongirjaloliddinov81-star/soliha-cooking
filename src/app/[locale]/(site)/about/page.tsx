import { Cake, Clock, Gift, Leaf, Star } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageShell } from "@/components/layout/page-shell";
import { Reveal } from "@/components/motion/reveal";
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
  const th = await getTranslations("home");
  const [business, content, gallery] = await Promise.all([getBusiness(), getContent(), getGallery({ homeOnly: true })]);
  const body = content["about.body"] ? tr(content["about.body"], locale) : t("defaultBody", { year: business?.settings.established_year ?? 2020 });
  const imgs = gallery.images.slice(0, 3).map((g) => imageUrl(g.storage_path, "gallery")).filter((x): x is string => !!x);
  const values = [
    { icon: Leaf, key: "whyHalal" },
    { icon: Star, key: "whyQuality" },
    { icon: Clock, key: "whyFresh" },
    { icon: Gift, key: "whyPresentation" },
    { icon: Cake, key: "whyCustom" },
  ] as const;

  return (
    <>
      <PageShell crumbs={[{ label: t("title") }]} a={t("titleA")} b={t("titleB")} eyebrow={t("eyebrow")}>
        <div className="grid items-start gap-10 lg:grid-cols-2">
          <Reveal>
            <div className="space-y-4 whitespace-pre-line text-lg leading-relaxed text-chocolate-600">{body}</div>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/menu" className="pill-gold h-13 px-7">{t("ctaMenu")}</Link>
              <Link href="/contact" className="pill h-13 px-7">{t("ctaContact")}</Link>
            </div>
          </Reveal>
          {imgs.length > 0 && (
            <Reveal delay={0.1} className="grid grid-cols-2 gap-3">
              {imgs.map((src, i) => (
                <div key={src} className={i === 0 ? "relative col-span-2 aspect-[16/10] overflow-hidden rounded-[1.75rem]" : "relative aspect-square overflow-hidden rounded-[1.75rem]"}>
                  <Image src={src} alt="" fill sizes="(min-width:1024px) 45vw, 100vw" className="object-cover" />
                </div>
              ))}
            </Reveal>
          )}
        </div>
      </PageShell>
      <section className="px-2 pt-2 sm:px-3 sm:pt-3">
        <div className="mx-auto max-w-[90rem] rounded-[2rem] bg-beige px-5 py-12 sm:px-10 sm:py-16 lg:px-14">
          <h2 className="font-display text-3xl font-black sm:text-4xl">{t("valuesA")} <span className="tone-gold">{t("valuesB")}</span></h2>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {values.map(({ icon: Icon, key }) => (
              <div key={key} className="rounded-[1.5rem] bg-white p-6">
                <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-gold-500"><Icon className="size-6" aria-hidden /></span>
                <h3 className="mt-5 text-lg font-extrabold">{th(`${key}Title`)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-chocolate-500">{th(`${key}Text`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
