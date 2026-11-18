import { Phone, Send } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/primitives";
import type { Locale } from "@/i18n/routing";
import { tr } from "@/lib/i18n/text";
import { getBusiness } from "@/server/business";

/**
 * PHASE 1 homepage: brand hero + honest "site under construction" contact
 * block. The full homepage (categories, products, gallery, reviews…) is built
 * in Phase 2 on top of the catalog. Every button here performs a real action.
 */
export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const tc = await getTranslations("common");
  const business = await getBusiness();
  const s = business?.settings;
  const phone = s?.phones[0];

  return (
    <section className="relative isolate overflow-hidden">
      {/* Decorative background: soft blush glow + fine gold rings */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_70%,transparent)]">
        <div className="absolute -right-40 -top-40 size-[38rem] rounded-full bg-blush-200/50 blur-3xl" />
        <div className="absolute -bottom-48 -left-32 size-[30rem] rounded-full bg-gold-100/70 blur-3xl" />
        <div className="absolute right-[8%] top-1/2 hidden size-[26rem] -translate-y-1/2 rounded-full border border-gold-500/30 lg:block" />
        <div className="absolute right-[12%] top-1/2 hidden size-[20rem] -translate-y-1/2 rounded-full border border-gold-500/20 lg:block" />
      </div>

      <Container className="grid min-h-[78dvh] items-center gap-12 py-20 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <Reveal>
            <p className="inline-flex items-center gap-3 text-xs font-bold uppercase tracking-[0.3em] text-gold-600">
              <span className="h-px w-10 bg-gold-500" />
              {tc("since", { year: s?.established_year ?? 2020 })}
            </p>
          </Reveal>
          <Reveal delay={0.08}>
            <h1 className="mt-6 font-display text-6xl font-semibold leading-[0.95] sm:text-7xl lg:text-8xl">
              {s?.tagline ? tr(s.tagline, locale) : "TORTlar olami!"}
            </h1>
          </Reveal>
          <Reveal delay={0.16}>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-chocolate-600 sm:text-xl">
              {t("slogan")}
            </p>
          </Reveal>
          <Reveal delay={0.24} className="mt-10 flex flex-wrap gap-3">
            {phone && (
              <Button asChild size="lg">
                <a href={`tel:${phone}`}>
                  <Phone className="size-4" aria-hidden />
                  {t("orderNow")}
                </a>
              </Button>
            )}
            {s?.telegram_admin_username && (
              <Button asChild size="lg" variant="outline">
                <a href={`https://t.me/${s.telegram_admin_username}`} target="_blank" rel="noopener noreferrer">
                  <Send className="size-4 text-gold-600" aria-hidden />
                  Telegram
                </a>
              </Button>
            )}
          </Reveal>
        </div>

        <Reveal delay={0.2} className="glass rounded-[2rem] p-8 shadow-lift sm:p-10">
          <h2 className="font-display text-3xl font-semibold">{t("foundationTitle")}</h2>
          <p className="mt-3 leading-relaxed text-chocolate-600">{t("foundationBody")}</p>
          {!business && (
            <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              Supabase is not configured yet — see README → “Setup”.
            </p>
          )}
        </Reveal>
      </Container>
    </section>
  );
}
