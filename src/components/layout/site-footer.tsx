import { MapPin, Phone, Send } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { InstagramIcon } from "@/components/brand/social-icons";
import { Container } from "@/components/ui/primitives";
import { WorkingHoursList } from "@/features/home/working-hours";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { tr } from "@/lib/i18n/text";
import { formatPhone } from "@/lib/utils";
import type { Business } from "@/server/business";
import { getCategories, getContent } from "@/server/catalog";
import { LanguageSwitcher } from "./language-switcher";
import { siteNav } from "./site-nav";

const h = "mb-4 font-sans text-xs font-bold uppercase tracking-[0.25em] text-gold-400";

/** Footer — contact data from Admin → Settings, text from Admin → Content. */
export async function SiteFooter({ business }: { business: Business | null }) {
  const t = await getTranslations("footer");
  const tn = await getTranslations("nav");
  const locale = (await getLocale()) as Locale;
  const s = business?.settings;
  const [categories, content] = business ? await Promise.all([getCategories(), getContent()]) : [[], {}];
  const description = content["footer.description"] ? tr(content["footer.description"], locale) : t("description");

  return (
    <footer className="mt-12 bg-chocolate-900 text-chocolate-100">
      <Container className="grid gap-12 py-16 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <Logo src={s?.logo_url} tone="light" />
          {s?.tagline && <p className="mt-5 font-display text-2xl text-gold-300">{tr(s.tagline, locale)}</p>}
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-chocolate-200">{description}</p>
          <div className="mt-6 flex items-center gap-3">
            <LanguageSwitcher tone="light" />
            {s?.instagram_url && (
              <a href={s.instagram_url} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="inline-flex size-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20">
                <InstagramIcon className="size-4" />
              </a>
            )}
            {s?.telegram_channel_url && (
              <a href={s.telegram_channel_url} target="_blank" rel="noopener noreferrer" aria-label={t("telegramChannel")} className="inline-flex size-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20">
                <Send className="size-4" aria-hidden />
              </a>
            )}
          </div>
        </div>

        <nav aria-label={t("navigation")}>
          <h2 className={h}>{t("navigation")}</h2>
          <ul className="space-y-2 text-sm">
            {siteNav.map((n) => (
              <li key={n.href}><Link href={n.href} className="hover:text-white">{tn(n.key)}</Link></li>
            ))}
          </ul>
        </nav>

        <nav aria-label={t("categories")}>
          <h2 className={h}>{t("categories")}</h2>
          <ul className="space-y-2 text-sm">
            {categories.slice(0, 8).map((c) => (
              <li key={c.id}><Link href={`/menu?category=${c.slug}`} className="hover:text-white">{tr(c.name, locale)}</Link></li>
            ))}
          </ul>
        </nav>

        <div className="space-y-8">
          <div>
            <h2 className={h}>{t("contacts")}</h2>
            <ul className="space-y-3 text-sm">
              {s?.address && (
                <li className="flex gap-3">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-gold-400" aria-hidden />
                  <span>
                    {tr(s.address, locale)}
                    {s.map_url && (
                      <> · <a href={s.map_url} target="_blank" rel="noopener noreferrer" className="underline decoration-gold-500/50 underline-offset-4 hover:text-white">{t("openMap")}</a></>
                    )}
                  </span>
                </li>
              )}
              {s?.phones.map((p) => (
                <li key={p} className="flex gap-3">
                  <Phone className="size-4 shrink-0 text-gold-400" aria-hidden />
                  <a href={`tel:${p}`} className="hover:text-white">{formatPhone(p)}</a>
                </li>
              ))}
              {s?.telegram_admin_username && (
                <li className="flex gap-3">
                  <Send className="size-4 shrink-0 text-gold-400" aria-hidden />
                  <a href={`https://t.me/${s.telegram_admin_username}`} target="_blank" rel="noopener noreferrer" className="hover:text-white">@{s.telegram_admin_username}</a>
                </li>
              )}
            </ul>
          </div>
          {s && (
            <div>
              <h2 className={h}>{t("workingHours")}</h2>
              <WorkingHoursList hours={s.working_hours} className="space-y-0.5 text-sm" />
            </div>
          )}
        </div>
      </Container>
      <div className="border-t border-white/10">
        <Container className="flex flex-col gap-3 py-6 text-xs text-chocolate-300 sm:flex-row sm:items-center sm:justify-between">
          <span>{t("rights", { year: new Date().getFullYear() })}</span>
          <span className="flex gap-5">
            <Link href="/legal/privacy" className="hover:text-white">{t("privacy")}</Link>
            <Link href="/legal/terms" className="hover:text-white">{t("terms")}</Link>
          </span>
        </Container>
      </div>
    </footer>
  );
}
