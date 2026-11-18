import { LogOut } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { requirePageCapability } from "@/lib/auth/guards";
import { logoutAction } from "@/server/actions/auth";

export const metadata = { robots: { index: false, follow: false } };

/** Kitchen Dashboard shell — fast, simple, tablet-first. Full board in Phase 5. */
export default async function KitchenLayout({ children, params }: LayoutProps<"/[locale]/kitchen">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requirePageCapability("kitchen.view", "/kitchen");
  const t = await getTranslations("kitchen");
  const tn = await getTranslations("nav");

  return (
    <div className="min-h-dvh bg-chocolate-950 text-white">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
        <div>
          <p className="font-display text-2xl font-semibold">{t("title")}</p>
          <p className="text-xs text-chocolate-300">{user.fullName ?? user.email}</p>
        </div>
        <div className="flex items-center gap-2">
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
