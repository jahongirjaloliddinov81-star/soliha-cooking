import { LogOut } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { TelegramBridgeIfApp } from "@/features/telegram/telegram-app-only";
import { Link } from "@/i18n/navigation";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import type { Locale } from "@/i18n/routing";
import { requirePageCapability } from "@/lib/auth/guards";
import { logoutAction } from "@/server/actions/auth";

export const metadata = { robots: { index: false, follow: false } };

export default async function CourierLayout({ children, params }: LayoutProps<"/[locale]/courier">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const user = await requirePageCapability("delivery.myOrders", "/courier");
  const t = await getTranslations("k");
  const tn = await getTranslations("nav");
  return (
    <div className="min-h-dvh bg-ivory">
      <TelegramBridgeIfApp />
      <header className="flex items-center justify-between gap-3 border-b border-border bg-white px-4 py-3">
        <div>
          <Link href="/" className="font-display text-2xl font-semibold hover:text-gold-400" aria-label="SOLIHA COOKING">SOLIHA · {t("courierTitle")}</Link>
          <p className="text-xs text-muted">{user.fullName ?? user.email}</p>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <form action={logoutAction}>
            <button type="submit" className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm hover:bg-ivory"><LogOut className="size-4" aria-hidden /> {tn("logout")}</button>
          </form>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-2xl p-4">{children}</main>
    </div>
  );
}
