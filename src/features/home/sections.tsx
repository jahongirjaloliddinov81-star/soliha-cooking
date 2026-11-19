import { ArrowRight, Cake, Clock, Gift, HandHeart, Leaf, MapPin, Phone, Send, Sparkles, Star, Truck } from "lucide-react";
import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { InstagramIcon } from "@/components/brand/social-icons";
import { Reveal } from "@/components/motion/reveal";
import { buttonClasses } from "@/components/ui/button";
import { Badge, Container, SectionHeading } from "@/components/ui/primitives";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { tr } from "@/lib/i18n/text";
import { cn, formatPhone } from "@/lib/utils";
import type { Business } from "@/server/business";
import type { Category, GalleryImage, Promotion, Review } from "@/server/catalog";
import { WorkingHoursList } from "./working-hours";


export async function CategoryGrid({ categories }: { categories: Category[] }) {
  const t = await getTranslations("home");
  const locale = (await getLocale()) as Locale;
  if (!categories.length) return null;
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <Reveal>
          <SectionHeading eyebrow={t("categoriesEyebrow")} title={t("categoriesTitle")} lead={t("categoriesLead")} />
        </Reveal>
        <div className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">
          {categories.map((c, i) => {
            const img = imageUrl(c.image_path);
            return (
              <Reveal key={c.id} delay={Math.min(i * 0.04, 0.3)}>
                <Link
                  href={`/menu?category=${c.slug}`}
                  className="group relative block aspect-[4/5] overflow-hidden rounded-[1.75rem] bg-cream shadow-soft transition-all duration-500 hover:-translate-y-1 hover:shadow-lift sm:aspect-square"
                >
                  {img ? (
                    <Image src={img} alt="" fill sizes="(min-width:1024px) 25vw, 50vw" className="object-cover transition-transform duration-700 group-hover:scale-110" />
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-blush-100 via-cream to-gold-100" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-chocolate-950/75 via-chocolate-950/10 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-4 sm:p-5">
                    <h3 className="font-display text-xl font-semibold leading-tight text-white sm:text-2xl">{tr(c.name, locale)}</h3>
                    <span className="glass inline-flex size-9 shrink-0 items-center justify-center rounded-full opacity-0 transition-all duration-500 group-hover:opacity-100">
                      <ArrowRight className="size-4" aria-hidden />
                    </span>
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </Container>
    </section>
  );
}

export async function WhyUs() {
  const t = await getTranslations("home");
  const items = [
    { icon: Leaf, key: "whyHalal" },
    { icon: Star, key: "whyQuality" },
    { icon: Clock, key: "whyFresh" },
    { icon: Gift, key: "whyPresentation" },
    { icon: Cake, key: "whyCustom" },
    { icon: Truck, key: "whyDelivery" },
  ] as const;
  return (
    <section className="relative overflow-hidden bg-cream py-20 sm:py-28">
      <div aria-hidden className="absolute -right-32 top-10 size-96 rounded-full border border-gold-500/20" />
      <Container>
        <Reveal>
          <SectionHeading eyebrow={t("whyEyebrow")} title={t("whyTitle")} />
        </Reveal>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ icon: Icon, key }, i) => (
            <Reveal key={key} delay={i * 0.06}>
              <div className="group h-full rounded-[var(--radius-card)] border border-white bg-white/70 p-7 shadow-soft backdrop-blur transition-all duration-500 hover:-translate-y-1 hover:shadow-lift">
                <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-gold-100 to-gold-200 text-gold-800 transition-transform duration-500 group-hover:rotate-6 group-hover:scale-110">
                  <Icon className="size-6" aria-hidden />
                </span>
                <h3 className="mt-5 font-display text-2xl font-semibold">{t(`${key}Title`)}</h3>
                <p className="mt-2 leading-relaxed text-chocolate-600">{t(`${key}Text`)}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  );
}

export async function CustomCakePromo({ title, image }: { title: string; image: string | null }) {
  const t = await getTranslations("home");
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <div className="relative isolate overflow-hidden rounded-[2.5rem] bg-chocolate-900 text-white shadow-lift">
          <div aria-hidden className="absolute -left-24 -top-24 -z-10 size-96 rounded-full bg-burgundy-600/50 blur-3xl" />
          <div aria-hidden className="absolute -bottom-32 right-1/3 -z-10 size-80 rounded-full bg-gold-500/25 blur-3xl" />
          <div className="grid items-center gap-8 lg:grid-cols-2">
            <div className="p-8 sm:p-12 lg:p-16">
              <Reveal>
                <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.3em] text-gold-300">
                  <Sparkles className="size-4" aria-hidden /> {t("customEyebrow")}
                </p>
                <h2 className="mt-5 font-display text-4xl font-semibold leading-tight sm:text-5xl lg:text-6xl">{title}</h2>
                <p className="mt-5 max-w-lg text-lg leading-relaxed text-chocolate-100">{t("customText")}</p>
                <Link href="/custom-cake" className={cn(buttonClasses("gold", "lg"), "mt-9")}>
                  {t("customCta")} <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Reveal>
            </div>
            <div className="relative h-72 sm:h-96 lg:h-full lg:min-h-[32rem]">
              {image && <Image src={image} alt="" fill sizes="(min-width:1024px) 50vw, 100vw" className="object-cover" />}
              <div className="absolute inset-0 bg-gradient-to-r from-chocolate-900 via-chocolate-900/20 to-transparent lg:via-chocolate-900/10" />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

export async function GalleryStrip({ images }: { images: GalleryImage[] }) {
  const t = await getTranslations("home");
  const tc = await getTranslations("common");
  const locale = (await getLocale()) as Locale;
  if (!images.length) return null;
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <Reveal>
            <SectionHeading align="left" eyebrow={t("galleryEyebrow")} title={t("galleryTitle")} />
          </Reveal>
          <Link href="/gallery" className={buttonClasses("outline", "md")}>
            {t("galleryCta")} <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <div className="mt-12 columns-2 gap-4 sm:columns-3 [&>*]:mb-4">
          {images.slice(0, 6).map((g, i) => {
            const src = imageUrl(g.storage_path, "gallery");
            if (!src) return null;
            return (
              <Reveal key={g.id} delay={i * 0.05} className="break-inside-avoid">
                <figure className="group relative overflow-hidden rounded-[1.5rem] shadow-soft">
                  <Image
                    src={src}
                    alt={g.caption ? tr(g.caption, locale) : ""}
                    width={700}
                    height={i % 3 === 0 ? 900 : 620}
                    sizes="(min-width:640px) 33vw, 50vw"
                    className="h-auto w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  {(g.caption || g.is_demo) && (
                    <figcaption className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-chocolate-950/70 to-transparent p-4 text-sm font-semibold text-white opacity-0 transition-opacity duration-500 group-hover:opacity-100">
                      <span>{g.caption ? tr(g.caption, locale) : ""}</span>
                      {g.is_demo && <Badge className="bg-white/90">{tc("demoBadge")}</Badge>}
                    </figcaption>
                  )}
                </figure>
              </Reveal>
            );
          })}
        </div>
      </Container>
    </section>
  );
}

export async function Testimonials({ reviews }: { reviews: Review[] }) {
  const t = await getTranslations("home");
  const tc = await getTranslations("common");
  const locale = (await getLocale()) as Locale;
  const fmt = new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { dateStyle: "medium" });
  return (
    <section className="bg-cream py-20 sm:py-28">
      <Container>
        <Reveal>
          <SectionHeading eyebrow={t("reviewsEyebrow")} title={t("reviewsTitle")} />
        </Reveal>
        {reviews.length === 0 ? (
          <p className="mt-10 text-center text-muted">{t("reviewsEmpty")}</p>
        ) : (
          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {reviews.slice(0, 4).map((r, i) => (
              <Reveal key={r.id} delay={i * 0.06}>
                <figure className="flex h-full flex-col rounded-[var(--radius-card)] bg-white p-6 shadow-soft">
                  <div className="flex items-center justify-between">
                    <div className="flex gap-0.5" aria-label={`${r.rating}/5`}>
                      {Array.from({ length: 5 }, (_, k) => (
                        <Star key={k} className={cn("size-4", k < r.rating ? "fill-gold-500 text-gold-500" : "text-chocolate-200")} aria-hidden />
                      ))}
                    </div>
                    {r.is_demo && <Badge>{tc("demoBadge")}</Badge>}
                  </div>
                  {r.body && <blockquote className="mt-4 flex-1 leading-relaxed text-chocolate-700">“{r.body}”</blockquote>}
                  <figcaption className="mt-5 border-t border-border pt-4">
                    <p className="font-semibold">{r.author_name}</p>
                    <p className="text-xs text-muted">{fmt.format(new Date(r.created_at))}</p>
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        )}
        <div className="mt-10 text-center">
          <Link href="/account/reviews" className={buttonClasses("outline", "md")}>
            <HandHeart className="size-4" aria-hidden /> {t("writeReview")}
          </Link>
        </div>
      </Container>
    </section>
  );
}

export async function PromoBanners({ promos }: { promos: Promotion[] }) {
  const locale = (await getLocale()) as Locale;
  const tc = await getTranslations("common");
  if (!promos.length) return null;
  return (
    <section className="pt-10">
      <Container className="grid gap-4 md:grid-cols-2">
        {promos.slice(0, 2).map((p) => {
          const img = imageUrl(p.image_path, "brand");
          const inner = (
            <div className="relative isolate flex min-h-44 items-end overflow-hidden rounded-[2rem] bg-burgundy-600 p-8 text-white shadow-soft">
              {img && <Image src={img} alt="" fill sizes="50vw" className="-z-10 object-cover opacity-60" />}
              <div className="absolute inset-0 -z-10 bg-gradient-to-r from-burgundy-800/90 to-transparent" />
              <div>
                {p.is_demo && <Badge className="mb-2 bg-white/90">{tc("demoBadge")}</Badge>}
                <p className="font-display text-3xl font-semibold">{tr(p.title, locale)}</p>
                {p.subtitle && <p className="mt-1 text-white/85">{tr(p.subtitle, locale)}</p>}
              </div>
            </div>
          );
          return p.link_url ? (
            <Link key={p.id} href={p.link_url} className="block transition-transform duration-500 hover:-translate-y-1">
              {inner}
            </Link>
          ) : (
            <div key={p.id}>{inner}</div>
          );
        })}
      </Container>
    </section>
  );
}

export async function LocationSection({ business }: { business: Business | null }) {
  const t = await getTranslations("home");
  const tf = await getTranslations("footer");
  const locale = (await getLocale()) as Locale;
  const s = business?.settings;
  if (!s) return null;
  const mapSrc =
    s.latitude != null && s.longitude != null
      ? `https://www.google.com/maps?q=${s.latitude},${s.longitude}&z=16&output=embed`
      : null;
  return (
    <section className="px-2 pt-2 sm:px-3 sm:pt-3" id="location">
      <div className="mx-auto grid max-w-[90rem] gap-10 rounded-[2rem] bg-white px-5 py-12 sm:px-10 sm:py-16 lg:grid-cols-[1fr_1.3fr] lg:items-center lg:px-14">
        <Reveal>
          <SectionHeading align="left" eyebrow={t("locationEyebrow")} title={t("locationTitle")} />
          <ul className="mt-8 space-y-5">
            {s.address && (
              <li className="flex gap-4">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-beige text-gold-700"><MapPin className="size-5" aria-hidden /></span>
                <div>
                  <p className="font-semibold">{tr(s.address, locale)}</p>
                  {s.map_url && (
                    <a href={s.map_url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-burgundy-600 hover:underline">
                      {tf("openMap")}
                    </a>
                  )}
                </div>
              </li>
            )}
            <li className="flex gap-4">
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-beige text-gold-700"><Phone className="size-5" aria-hidden /></span>
              <div className="flex flex-col">
                {s.phones.map((p) => (
                  <a key={p} href={`tel:${p}`} className="font-semibold hover:text-burgundy-600">{formatPhone(p)}</a>
                ))}
              </div>
            </li>
            <li className="flex gap-4">
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-beige text-gold-700"><Clock className="size-5" aria-hidden /></span>
              <WorkingHoursList hours={s.working_hours} />
            </li>
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            {s.instagram_url && (
              <a href={s.instagram_url} target="_blank" rel="noopener noreferrer" className={buttonClasses("outline", "md")}>
                <InstagramIcon className="size-4" aria-hidden /> Instagram
              </a>
            )}
            {s.telegram_channel_url && (
              <a href={s.telegram_channel_url} target="_blank" rel="noopener noreferrer" className={buttonClasses("outline", "md")}>
                <Send className="size-4" aria-hidden /> {tf("telegramChannel")}
              </a>
            )}
          </div>
        </Reveal>
        {mapSrc && (
          <Reveal delay={0.1}>
            <div className="overflow-hidden rounded-[2rem] border border-border bg-cream shadow-lift">
              <iframe
                title={t("mapTitle")}
                src={mapSrc}
                className="h-[26rem] w-full grayscale-[25%]"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>
          </Reveal>
        )}
      </div>
    </section>
  );
}
