import { ArrowRight, ArrowUpRight, BadgeCheck, BellRing, Briefcase, Cake, ChefHat, Leaf, PackageCheck, Send, ShoppingBag, Sparkles, Star, UtensilsCrossed } from "lucide-react";
import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Reveal } from "@/components/motion/reveal";
import { SectionHeading, TwoTone } from "@/components/ui/primitives";
import { ProductGrid } from "@/features/catalog/product-grid";
import { BotQr } from "@/features/telegram/bot-qr";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { tr } from "@/lib/i18n/text";
import { cn } from "@/lib/utils";
import type { Category, Product, Review } from "@/server/catalog";
import type { NewsPost } from "@/server/content";

/** White rounded sheet holding one homepage/page section. */
export function Sheet({ children, className, inner, id, tone = "white" }: { children: ReactNode; className?: string; inner?: string; id?: string; tone?: "white" | "ink" | "gold" | "beige" }) {
  const bg = { white: "bg-white", ink: "bg-chocolate-900 text-white", gold: "bg-gold-500 text-chocolate-900", beige: "bg-beige" }[tone];
  return (
    <section id={id} className={cn("px-2 pt-2 sm:px-3 sm:pt-3", className)}>
      <div className={cn("mx-auto max-w-[90rem] overflow-hidden rounded-[2rem] px-5 py-12 sm:px-10 sm:py-16 lg:px-14", bg, inner)}>{children}</div>
    </section>
  );
}

function SeeAll({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="pill h-11 shrink-0 px-5 text-sm">
      {label} <ArrowRight className="size-4" aria-hidden />
    </Link>
  );
}

export async function HomeHero({ title, subtitle, since, image, logo }: { title: string; subtitle: string; since: number | null; image: string | null; logo: ReactNode }) {
  const t = await getTranslations("home");
  const tc = await getTranslations("common");
  const words = title.trim().split(/\s+/);
  const last = words.pop();
  const slogans = [t("sloganHalal"), t("sloganQuality"), t("sloganChoice")];
  return (
    <Sheet inner="py-10 sm:py-14 lg:py-16">
      {/* Hero is visible straight away (no fade-in): search, ad and link previews screenshot it before scripts run. */}
      <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
        <div>
          {logo && <div className="mb-6">{logo}</div>}
          <p className="inline-flex items-center gap-3 text-xs font-bold uppercase tracking-[0.28em] text-chocolate-400">
            <span className="h-px w-10 bg-gold-500" />
            SOLIHA COOKING{since ? ` · ${tc("since", { year: since })}` : ""}
          </p>
          <h1 className="mt-5 font-display text-[3.2rem] font-black uppercase leading-[0.95] tracking-tight sm:text-7xl xl:text-[5.5rem]">
            {words.length ? <TwoTone a={words.join(" ")} b={last} /> : <span className="tone-gold">{last}</span>}
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-chocolate-500">{subtitle}</p>
          <ul className="mt-6 flex flex-wrap gap-2">
            {slogans.map((s) => (
              <li key={s} className="pill px-4 py-2 text-sm">
                <BadgeCheck className="size-4 text-gold-700" aria-hidden /> {s}
              </li>
            ))}
          </ul>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/menu" className="pill-gold h-14 px-8 text-base">
              <ShoppingBag className="size-5" aria-hidden /> {t("orderNow")}
            </Link>
            <Link href="/custom-cake" className="pill-ink h-14 px-8 text-base">
              <Cake className="size-5" aria-hidden /> {t("customCta")}
            </Link>
          </div>
        </div>
        <div className="relative">
          <div className="relative aspect-[4/4.2] overflow-hidden rounded-[2rem] bg-beige sm:aspect-[5/4.4] lg:aspect-[4/4.4]">
            {image ? (
              <Image src={image} alt="" fill priority sizes="(min-width:1024px) 45vw, 100vw" className="object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center font-display text-6xl font-black text-gold-500">SOLIHA</div>
            )}
          </div>
          <div className="absolute -bottom-5 left-5 flex items-center gap-3 rounded-full bg-white py-2.5 pl-2.5 pr-5 shadow-lift sm:left-8">
            <span className="inline-flex size-10 items-center justify-center rounded-full bg-gold-500"><Leaf className="size-5" aria-hidden /></span>
            <span className="text-sm font-extrabold">{t("sloganHalal")}</span>
          </div>
          <div className="absolute -top-4 right-5 hidden items-center gap-2 rounded-full bg-chocolate-900 px-5 py-3 text-sm font-bold text-white shadow-lift sm:flex">
            <Star className="size-4 fill-gold-500 text-gold-500" aria-hidden /> {t("sloganQuality")}
          </div>
        </div>
      </div>
    </Sheet>
  );
}

export async function BrandStatement() {
  const t = await getTranslations("home");
  const items = [t("heroTitle"), t("sloganHalal"), t("sloganQuality"), t("sloganChoice")];
  const row = [...items, ...items];
  return (
    <section className="px-2 pt-2 sm:px-3 sm:pt-3" aria-label={items.join(" · ")}>
      <div className="mx-auto max-w-[90rem] overflow-hidden rounded-[2rem] bg-chocolate-900 py-7 text-white sm:py-9">
        <div className="flex w-max animate-[marquee_38s_linear_infinite] gap-10 whitespace-nowrap motion-reduce:animate-none" aria-hidden>
          {[...row, ...row].map((s, i) => (
            <span key={i} className={cn("flex items-center gap-10 font-display text-3xl font-black uppercase sm:text-5xl", i % 2 ? "text-gold-500" : "text-white")}>
              {s} <Sparkles className="size-6 text-gold-500 sm:size-8" />
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

export async function CategoryTiles({ categories }: { categories: Category[] }) {
  const t = await getTranslations("home");
  const locale = (await getLocale()) as Locale;
  if (!categories.length) return null;
  return (
    <Sheet>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <SectionHeading align="left" eyebrow={t("categoriesEyebrow")} title={<TwoTone a={t("catA")} b={t("catB")} />} />
        <SeeAll href="/menu" label={t("catalogCta")} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
        {categories.slice(0, 12).map((c, i) => {
          const img = imageUrl(c.image_path);
          return (
            <Reveal key={c.id} delay={Math.min(i * 0.03, 0.24)}>
              <Link href={`/menu?category=${c.slug}`} className="group flex h-full flex-col items-center rounded-[1.5rem] bg-blush-50 p-3 text-center transition-colors hover:bg-gold-100">
                <span className="relative block aspect-square w-full overflow-hidden rounded-[1.15rem] bg-white">
                  {img ? (
                    <Image src={img} alt="" fill sizes="(min-width:1024px) 15vw, 45vw" className="object-cover transition-transform duration-700 group-hover:scale-110" />
                  ) : (
                    <span className="flex h-full items-center justify-center"><ChefHat className="size-10 text-gold-500" aria-hidden /></span>
                  )}
                </span>
                <span className="mt-3 line-clamp-2 px-1 text-sm font-extrabold leading-tight sm:text-base">{tr(c.name, locale)}</span>
              </Link>
            </Reveal>
          );
        })}
      </div>
    </Sheet>
  );
}

export async function ProductShelf({ eyebrow, a, b, href, cta, products, favorites }: { eyebrow: string; a: string; b: string; href: string; cta: string; products: Product[]; favorites: Set<string> }) {
  if (!products.length) return null;
  return (
    <Sheet tone="beige">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <SectionHeading align="left" eyebrow={eyebrow} title={<TwoTone a={a} b={b} />} />
        <Link href={href} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold hover:bg-gold-200">
          {cta} <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      <ProductGrid products={products} favorites={favorites} />
    </Sheet>
  );
}

export async function CustomCakeBand({ title, image }: { title: string; image: string | null }) {
  const t = await getTranslations("home");
  const steps = [t("customStep1"), t("customStep2"), t("customStep3")];
  return (
    <Sheet tone="gold" inner="p-0 sm:p-0 lg:p-0">
      <div className="grid items-stretch lg:grid-cols-2">
        <div className="px-6 py-12 sm:px-12 sm:py-16 lg:px-14">
          <Reveal>
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.28em] text-chocolate-700">
              <Sparkles className="size-4" aria-hidden /> {t("customEyebrow")}
            </p>
            <h2 className="mt-4 font-display text-4xl font-black leading-tight sm:text-5xl">{title}</h2>
            <p className="mt-4 max-w-lg text-lg leading-relaxed text-chocolate-800">{t("customText")}</p>
            <ol className="mt-7 space-y-3">
              {steps.map((s, i) => (
                <li key={s} className="flex items-center gap-3 font-semibold">
                  <span className="inline-flex size-8 items-center justify-center rounded-full bg-chocolate-900 text-sm font-bold text-white">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
            <Link href="/custom-cake" className="pill-ink mt-9 h-14 px-8">
              {t("customCta")} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Reveal>
        </div>
        <div className="relative min-h-72 lg:min-h-full">
          {image ? <Image src={image} alt="" fill sizes="(min-width:1024px) 50vw, 100vw" className="object-cover" /> : <div className="absolute inset-0 flex items-center justify-center"><Cake className="size-32 text-chocolate-900/20" aria-hidden /></div>}
        </div>
      </div>
    </Sheet>
  );
}

export async function TelegramPromo({ bot }: { bot: string | null }) {
  const t = await getTranslations("home");
  if (!bot) return null;
  const perks = [
    { icon: UtensilsCrossed, text: t("tgPerkMenu") },
    { icon: PackageCheck, text: t("tgPerkTrack") },
    { icon: BellRing, text: t("tgPerkNotify") },
  ];
  return (
    <Sheet tone="ink">
      <div className="grid items-center gap-10 lg:grid-cols-[1.3fr_1fr]">
        <Reveal>
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.28em] text-gold-500">
            <Send className="size-4" aria-hidden /> Telegram
          </p>
          <h2 className="mt-4 font-display text-4xl font-black leading-tight sm:text-5xl">
            <TwoTone a={t("tgA")} b={t("tgB")} />
          </h2>
          <p className="mt-4 max-w-xl text-lg text-chocolate-200">{t("tgText")}</p>
          <ul className="mt-7 grid gap-3 sm:grid-cols-3">
            {perks.map(({ icon: Icon, text }) => (
              <li key={text} className="rounded-2xl bg-white/5 p-4">
                <Icon className="size-6 text-gold-500" aria-hidden />
                <p className="mt-3 text-sm font-semibold">{text}</p>
              </li>
            ))}
          </ul>
          <a href={bot} target="_blank" rel="noopener noreferrer" className="pill-gold mt-8 h-14 px-8">
            <Send className="size-5" aria-hidden /> {t("tgCta")}
          </a>
        </Reveal>
        <Reveal delay={0.1} className="flex justify-center">
          <div className="rounded-[2rem] bg-white p-6 text-center text-chocolate-900 shadow-lift">
            <BotQr url={bot} className="mx-auto size-52 sm:size-60" />
            <p className="mt-4 text-sm font-bold">{t("tgScan")}</p>
            <p className="text-xs text-chocolate-400">{bot.replace("https://", "")}</p>
          </div>
        </Reveal>
      </div>
    </Sheet>
  );
}

export async function DuoPromos() {
  const t = await getTranslations("home");
  const cards = [
    { href: "/catering", icon: UtensilsCrossed, title: t("cateringTitle"), text: t("cateringText"), cta: t("cateringCta"), tone: "bg-white" },
    { href: "/careers", icon: Briefcase, title: t("careersTitle"), text: t("careersText"), cta: t("careersCta"), tone: "bg-beige" },
  ];
  return (
    <section className="px-2 pt-2 sm:px-3 sm:pt-3">
      <div className="mx-auto grid max-w-[90rem] gap-2 sm:gap-3 md:grid-cols-2">
        {cards.map(({ href, icon: Icon, title, text, cta, tone }) => (
          <Link key={href} href={href} className={cn("group relative flex flex-col overflow-hidden rounded-[2rem] p-8 transition-transform duration-500 hover:-translate-y-1 sm:p-12", tone)}>
            <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-gold-500"><Icon className="size-7" aria-hidden /></span>
            <h3 className="mt-6 font-display text-3xl font-black sm:text-4xl">{title}</h3>
            <p className="mt-3 max-w-md text-chocolate-500">{text}</p>
            <span className="mt-8 inline-flex items-center gap-2 font-bold">
              {cta}
              <span className="inline-flex size-10 items-center justify-center rounded-full bg-chocolate-900 text-white transition-transform group-hover:rotate-45"><ArrowUpRight className="size-4" aria-hidden /></span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export async function NewsPreview({ posts }: { posts: NewsPost[] }) {
  const t = await getTranslations("news");
  const locale = (await getLocale()) as Locale;
  if (!posts.length) return null;
  return (
    <Sheet>
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <SectionHeading align="left" eyebrow={t("eyebrow")} title={<TwoTone a={t("titleA")} b={t("titleB")} />} />
        <SeeAll href="/news" label={t("all")} />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {posts.slice(0, 3).map((p) => <NewsCard key={p.id} post={p} locale={locale} kindLabel={t(`kind_${p.kind}`)} />)}
      </div>
    </Sheet>
  );
}

export function NewsCard({ post, locale, kindLabel }: { post: NewsPost; locale: Locale; kindLabel: string }) {
  const img = imageUrl(post.image_path, "brand");
  const date = new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { dateStyle: "long" }).format(new Date(post.published_at));
  return (
    <Link href={`/news/${post.slug}`} className="group flex h-full flex-col rounded-[1.75rem] bg-blush-50 p-3 transition-colors hover:bg-gold-100">
      <span className="relative block aspect-[16/10] overflow-hidden rounded-[1.35rem] bg-white">
        {img ? <Image src={img} alt="" fill sizes="(min-width:768px) 30vw, 100vw" className="object-cover transition-transform duration-700 group-hover:scale-105" /> : <span className="flex h-full items-center justify-center font-display text-3xl font-black text-gold-500/70">SOLIHA</span>}
        <span className={cn("absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-bold", post.kind === "deal" ? "bg-gold-500" : "bg-white")}>{kindLabel}</span>
      </span>
      <span className="flex flex-1 flex-col px-2 pb-2 pt-4">
        <span className="text-xs font-semibold text-chocolate-400">{date}</span>
        <span className="mt-1.5 font-display text-xl font-bold leading-snug">{tr(post.title, locale)}</span>
        {post.excerpt && <span className="mt-2 line-clamp-2 text-sm text-chocolate-500">{tr(post.excerpt, locale)}</span>}
      </span>
    </Link>
  );
}

export async function ReviewsStrip({ reviews }: { reviews: Review[] }) {
  const t = await getTranslations("home");
  const tc = await getTranslations("common");
  if (!reviews.length) return null;
  return (
    <Sheet>
      <SectionHeading eyebrow={t("reviewsEyebrow")} title={t("reviewsTitle")} />
      <div className="mt-10 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        {reviews.slice(0, 4).map((r) => (
          <figure key={r.id} className="flex flex-col rounded-[1.5rem] bg-blush-50 p-6">
            <div className="flex items-center justify-between">
              <div className="flex gap-0.5" aria-label={`${r.rating}/5`}>
                {Array.from({ length: 5 }, (_, k) => <Star key={k} className={cn("size-4", k < r.rating ? "fill-gold-500 text-gold-500" : "text-chocolate-200")} aria-hidden />)}
              </div>
              {r.is_demo && <span className="text-xs text-chocolate-400">{tc("demoBadge")}</span>}
            </div>
            {r.body && <blockquote className="mt-4 flex-1 leading-relaxed text-chocolate-700">“{r.body}”</blockquote>}
            <figcaption className="mt-4 font-bold">{r.author_name}</figcaption>
          </figure>
        ))}
      </div>
    </Sheet>
  );
}
