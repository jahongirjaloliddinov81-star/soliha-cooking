import { cookies } from "next/headers";
import { setRequestLocale } from "next-intl/server";
import { Analytics } from "@/components/layout/analytics";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { CartSync } from "@/features/cart/cart-sync";
import { TelegramBridge } from "@/features/telegram/telegram-bridge";
import { getSessionUser } from "@/lib/auth/guards";
import { getBusiness } from "@/server/business";
import type { Locale } from "@/i18n/routing";

export default async function SiteLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const [business, user, jar] = await Promise.all([getBusiness(), getSessionUser(), cookies()]);
  // Opened inside the Telegram Mini App: Telegram shows its own header, so the footer is dropped.
  const inTelegram = jar.get("tg_app")?.value === "1";

  return (
    <>
      <SiteHeader business={business} />
      <CartSync signedIn={!!user} />
      <main id="main">{children}</main>
      {inTelegram ? <TelegramBridge /> : <SiteFooter business={business} />}
      <Analytics id={business?.settings.google_analytics_id} />
    </>
  );
}
