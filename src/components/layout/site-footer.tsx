import { MapPin, Send } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { InstagramIcon } from "@/components/brand/social-icons";
import { BotQr } from "@/features/telegram/bot-qr";
import { WorkingHoursList } from "@/features/home/working-hours";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { tr } from "@/lib/i18n/text";
import { formatPhone } from "@/lib/utils";
import type { Business } from "@/server/business";
import { getCategories, getContent } from "@/server/catalog";
import { botLink } from "@/server/telegram/bot-link";
import { LanguageSwitcher } from "./language-switcher";
import { siteNav } from "./site-nav";

const h = "mb-5 font-sans text-xs font-bold uppercase tracking-[0.22em] text-chocolate-400";

/** Two-tone phone number: operator code in gold, the rest in ink. */
export function TwoTonePhone({ phone, className }: { phone: string; className?: string }) {
  const f = formatPhone(phone); // "+998 95 777 70 33"
  const cut = f.indexOf(" ", 5);
  return (
    <a href={`tel:${phone}`} className={className}>
      <span className="tone-gold">{cut > 0 ? f.slice(0, cut) : f}</span>
      {cut > 0 && <span>{f.slice(cut)}</span>}
    </a>
  );
}

/** Footer — contact data from Admin → Settings, text from Admin → Content. */
export async function SiteFooter({ business }: { business: Business | null }) {
  const t = await getTranslations("footer");
  const tn = await getTranslations("nav");
  const locale = (await getLocale()) as Locale;
  const s = business?.settings;
  const [categories, content, bot] = business ? await Promise.all([getCategories(), getContent(), botLink()]) : [[], {} as Awaited<ReturnType<typeof getContent>>, null];
  const description = content["footer.description"] ? tr(content["footer.description"], locale) : t("description");

  return (
    <footer className="px-2 py-2 sm:p-3">
      <div className="sheet mx-auto max-w-[90rem] overflow-hidden">
        <div className="grid gap-12 px-6 py-14 sm:px-10 lg:grid-cols-[1.3fr_1fr_1fr_1.3fr] lg:px-14">
          <div>
            <Logo src={s?.logo_url} className="size-28" />
            {s?.tagline && <p className="mt-5 font-display text-xl font-bold">{tr(s.tagline, locale)}</p>}
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-chocolate-500">{description}</p>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <LanguageSwitcher />
              {s?.instagram_url && (
                <a href={s.instagram_url} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="inline-flex size-11 items-center justify-center rounded-full bg-beige hover:bg-gold-200">
                  <InstagramIcon className="size-4" />
                </a>
              )}
              {s?.telegram_channel_url && (
                <a href={s.telegram_channel_url} target="_blank" rel="noopener noreferrer" aria-label={t("telegramChannel")} className="inline-flex size-11 items-center justify-center rounded-full bg-beige hover:bg-gold-200">
                  <Send className="size-4" aria-hidden />
                </a>
              )}
            </div>
          </div>

          <nav aria-label={t("navigation")}>
            <h2 className={h}>{t("navigation")}</h2>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm font-semibold lg:grid-cols-1">
              {siteNav.map((n) => (
                <li key={n.href}><Link href={n.href} className="text-chocolate-700 hover:text-gold-700">{tn(n.key)}</Link></li>
              ))}
            </ul>
          </nav>

          <div>
            <nav aria-label={t("categories")}>
              <h2 className={h}>{t("categories")}</h2>
              <ul className="space-y-2.5 text-sm font-semibold">
                {categories.slice(0, 8).map((c) => (
                  <li key={c.id}><Link href={`/menu?category=${c.slug}`} className="text-chocolate-700 hover:text-gold-700">{tr(c.name, locale)}</Link></li>
                ))}
              </ul>
            </nav>
            {s && Object.keys(s.working_hours ?? {}).length > 0 && (
              <div className="mt-8">
                <h2 className={h}>{t("workingHours")}</h2>
                <WorkingHoursList hours={s.working_hours} className="space-y-0.5 text-sm" />
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div>
              <h2 className={h}>{t("contacts")}</h2>
              <div className="space-y-1">
                {s?.phones.map((p) => <TwoTonePhone key={p} phone={p} className="block font-display text-2xl font-black tracking-tight sm:text-3xl" />)}
              </div>
              {s?.address && (
                <p className="mt-4 flex gap-2 text-sm text-chocolate-600">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-gold-600" aria-hidden />
                  <span>
                    {tr(s.address, locale)}
                    {s.map_url && (
                      <> · <a href={s.map_url} target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-gold-500 underline-offset-4">{t("openMap")}</a></>
                    )}
                  </span>
                </p>
              )}
              {s?.telegram_admin_username && (
                <a href={`https://t.me/${s.telegram_admin_username}`} target="_blank" rel="noopener noreferrer" className="mt-2 flex items-center gap-2 text-sm font-semibold text-chocolate-700 hover:text-gold-700">
                  <Send className="size-4 text-gold-600" aria-hidden /> @{s.telegram_admin_username}
                </a>
              )}
            </div>
            {bot && (
              <a href={bot} target="_blank" rel="noopener noreferrer" className="flex items-center gap-4 rounded-3xl bg-beige p-4 transition-colors hover:bg-gold-200">
                <BotQr url={bot} className="size-20 shrink-0 rounded-xl bg-white p-2" />
                <span>
                  <span className="block font-display text-lg font-bold leading-tight">{t("botTitle")}</span>
                  <span className="mt-1 block text-xs text-chocolate-600">{t("botText")}</span>
                </span>
              </a>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-3 border-t border-border px-6 py-6 text-xs text-chocolate-400 sm:flex-row sm:items-center sm:justify-between sm:px-10 lg:px-14">
          <span>{t("rights", { year: new Date().getFullYear() })}</span>
          <span className="flex gap-5">
            <Link href="/faq" className="hover:text-chocolate-900">{tn("faq")}</Link>
            <Link href="/legal/privacy" className="hover:text-chocolate-900">{t("privacy")}</Link>
            <Link href="/legal/terms" className="hover:text-chocolate-900">{t("terms")}</Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
