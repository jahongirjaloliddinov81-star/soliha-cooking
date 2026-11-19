import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Reveal } from "@/components/motion/reveal";
import { buttonClasses } from "@/components/ui/button";
import { Badge, Container } from "@/components/ui/primitives";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { formatMoney, tr } from "@/lib/i18n/text";
import { pageMetadata } from "@/lib/seo";
import { getCategories, getProducts } from "@/server/catalog";
import { effectivePrice } from "@/features/catalog/product-card";

export async function generateMetadata({ params }: PageProps<"/[locale]/cafe-menu">): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: "cafeMenu" });
  return pageMetadata({ path: "/cafe-menu", locale, title: t("title"), description: t("lead") });
}

/** Café menu — managed from Admin (products with "show in café menu"). */
export default async function CafeMenuPage({ params }: PageProps<"/[locale]/cafe-menu">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("cafeMenu");
  const tc = await getTranslations("common");
  const [categories, products] = await Promise.all([getCategories({ cafe: true }), getProducts({ cafe: true })]);
  const groups = categories
    .map((c) => ({ c, items: products.filter((p) => p.category_id === c.id) }))
    .filter((g) => g.items.length);
  const other = products.filter((p) => !categories.some((c) => c.id === p.category_id));

  return (
    <div className="relative overflow-hidden">
      <div aria-hidden className="absolute -right-40 top-0 -z-10 size-[36rem] rounded-full bg-blush-100 blur-3xl" />
      <Container className="py-14 sm:py-20">
        <header className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold-600">{t("eyebrow")}</p>
          <h1 className="mt-3 font-display text-6xl font-semibold">{t("title")}</h1>
          <div className="gold-rule mx-auto mt-6 w-40" />
          <p className="mt-6 text-lg text-muted">{t("lead")}</p>
          <Link href="/reservation" className={`${buttonClasses("primary", "md")} mt-8`}>{t("reserveCta")}</Link>
        </header>

        {groups.length === 0 && other.length === 0 && <p className="mt-16 text-center text-muted">{t("empty")}</p>}

        <div className="mt-16 grid gap-12 lg:grid-cols-2">
          {[...groups, ...(other.length ? [{ c: null, items: other }] : [])].map(({ c, items }, gi) => (
            <Reveal key={c?.id ?? "other"} delay={gi * 0.05}>
              <section className="rounded-[2rem] border border-border bg-white/80 p-7 shadow-soft backdrop-blur sm:p-9">
                <h2 className="font-display text-3xl font-semibold">{c ? tr(c.name, locale) : t("other")}</h2>
                <ul className="mt-6 space-y-5">
                  {items.map((p) => {
                    const price = effectivePrice(p);
                    const img = imageUrl(p.images[0]?.storage_path);
                    return (
                      <li key={p.id}>
                        <Link href={`/product/${p.slug}`} className="group flex gap-4">
                          <span className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-cream">
                            {img && <Image src={img} alt="" fill sizes="64px" className="object-cover transition-transform duration-500 group-hover:scale-110" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-baseline gap-2">
                              <span className="font-semibold group-hover:text-burgundy-600">{tr(p.name, locale)}</span>
                              <span className="mb-1 flex-1 border-b border-dotted border-chocolate-200" aria-hidden />
                              <span className="whitespace-nowrap font-semibold">{price.from ? `${t("from")} ` : ""}{formatMoney(price.current, locale)}</span>
                            </span>
                            {p.short_description && <span className="mt-0.5 block text-sm text-muted">{tr(p.short_description, locale)}</span>}
                            {p.is_demo && <Badge className="mt-1">{tc("demoBadge")}</Badge>}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </Reveal>
          ))}
        </div>
      </Container>
    </div>
  );
}
