import { LogOut } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { TelegramBridgeIfApp } from "@/features/telegram/telegram-app-only";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { Link } from "@/i18n/navigation";
import { requirePageCapability } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { logoutAction } from "@/server/actions/auth";
import type { Locale } from "@/i18n/routing";

export const metadata = { robots: { index: false, follow: false } };

/** Kitchen Dashboard shell — fast, simple, tablet-first. */
export default async function KitchenLayout({ children, params }: LayoutProps<"/[locale]/kitchen">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const user = await requirePageCapability("kitchen.view", "/kitchen");
  const t = await getTranslations("kitchen");
  const tn = await getTranslations("nav");

  return (
    <div className="min-h-dvh bg-chocolate-950 text-white">
      <TelegramBridgeIfApp />
      <header className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
        <div>
          <Link href="/" className="font-display text-2xl font-semibold hover:text-gold-400" aria-label="SOLIHA COOKING">SOLIHA · {t("title")}</Link>
          <p className="text-xs text-chocolate-300">{user.fullName ?? user.email}</p>
        </div>
        <div className="flex items-center gap-2">
          {can(user.roles, "dashboard.view") && <Link href="/admin" className="rounded-lg px-3 py-2 text-sm hover:bg-white/10">{t("toAdmin")}</Link>}
          <LanguageSwitcher tone="light" />
          <form action={logoutAction}>
            <button type="submit" className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm hover:bg-white/10">
              <LogOut className="size-4" aria-hidden /> {tn("logout")}
            </button>
          </form>
        </div>
      </header>
      <main id="main" className="p-5">{children}</main>
    </div>
  );
}
