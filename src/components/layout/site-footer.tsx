import { MapPin, Phone, Send } from "lucide-react";
import { InstagramIcon } from "@/components/brand/social-icons";
import { getLocale, getTranslations } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { Container } from "@/components/ui/primitives";
import type { Locale } from "@/i18n/routing";
import { tr } from "@/lib/i18n/text";
import { formatPhone } from "@/lib/utils";
import type { Business } from "@/server/business";
import { LanguageSwitcher } from "./language-switcher";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** Footer — all contact data comes from Admin → Settings (business_settings). */
export async function SiteFooter({ business }: { business: Business | null }) {
  const t = await getTranslations("footer");
  const locale = (await getLocale()) as Locale;
  const s = business?.settings;
  const dayFmt = new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { weekday: "short" });
  const hours = s?.working_hours ?? {};
  const hasHours = DAYS.some((d) => hours[d]);

  return (
    <footer className="mt-24 bg-chocolate-900 text-chocolate-100">
      <Container className="grid gap-12 py-16 md:grid-cols-3">
        <div>
          <Logo src={s?.logo_url} tone="light" />
          {s?.tagline && <p className="mt-5 font-display text-2xl text-gold-300">{tr(s.tagline, locale)}</p>}
          <div className="mt-6">
            <LanguageSwitcher tone="light" />
          </div>
        </div>

        <div>
          <h2 className="mb-4 font-sans text-xs font-bold uppercase tracking-[0.25em] text-gold-400">{t("contacts")}</h2>
          <ul className="space-y-3 text-sm">
            {s?.address && (
              <li className="flex gap-3">
                <MapPin className="mt-0.5 size-4 shrink-0 text-gold-400" aria-hidden />
                <span>
                  {tr(s.address, locale)}
                  {s.map_url && (
                    <>
                      {" · "}
                      <a href={s.map_url} target="_blank" rel="noopener noreferrer" className="underline decoration-gold-500/50 underline-offset-4 hover:text-white">
                        {t("openMap")}
                      </a>
                    </>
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
          </ul>
        </div>

        <div className="grid gap-8 sm:grid-cols-2 md:grid-cols-1">
          <div>
            <h2 className="mb-4 font-sans text-xs font-bold uppercase tracking-[0.25em] text-gold-400">{t("followUs")}</h2>
            <ul className="space-y-3 text-sm">
              {s?.instagram_url && (
                <li>
                  <a href={s.instagram_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-3 hover:text-white">
                    <InstagramIcon className="size-4 text-gold-400" aria-hidden /> Instagram
                  </a>
                </li>
              )}
              {s?.telegram_channel_url && (
                <li>
                  <a href={s.telegram_channel_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-3 hover:text-white">
                    <Send className="size-4 text-gold-400" aria-hidden /> {t("telegramChannel")}
                  </a>
                </li>
              )}
              {s?.telegram_admin_username && (
                <li>
                  <a href={`https://t.me/${s.telegram_admin_username}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-3 hover:text-white">
                    <Send className="size-4 text-gold-400" aria-hidden /> {t("telegramAdmin")}
                  </a>
                </li>
              )}
            </ul>
          </div>
          <div>
            <h2 className="mb-4 font-sans text-xs font-bold uppercase tracking-[0.25em] text-gold-400">{t("workingHours")}</h2>
            {hasHours ? (
              <ul className="space-y-1 text-sm">
                {DAYS.map((d, i) => {
                  const h = hours[d];
                  if (!h) return null;
                  const label = dayFmt.format(new Date(Date.UTC(2024, 0, 1 + i)));
                  return (
                    <li key={d} className="flex justify-between gap-6">
                      <span className="capitalize">{label}</span>
                      <span>{h.closed ? "—" : `${h.open}–${h.close}`}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-chocolate-300">{t("hoursNotSet")}</p>
            )}
          </div>
        </div>
      </Container>
      <div className="border-t border-white/10">
        <Container className="py-6 text-xs text-chocolate-300">{t("rights", { year: new Date().getFullYear() })}</Container>
      </div>
    </footer>
  );
}
