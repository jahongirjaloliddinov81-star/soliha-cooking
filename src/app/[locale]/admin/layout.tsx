import { ExternalLink, LogOut } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { adminNav } from "@/features/admin/navigation";
import { Link } from "@/i18n/navigation";
import { requirePageCapability } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { logoutAction } from "@/server/actions/auth";
import { getBusiness } from "@/server/business";

export const metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children, params }: LayoutProps<"/[locale]/admin">) {
  const { locale } = await params;
  setRequestLocale(locale);
  // Server-side gate for the whole dashboard (each page/action re-checks too).
  const user = await requirePageCapability("dashboard.view", "/admin");
  const business = await getBusiness();
  const t = await getTranslations("admin");
  const tn = await getTranslations("adminNav");
  const tr = await getTranslations("roles");
  const items = adminNav.filter((i) => i.available && can(user.roles, i.capability));

  return (
    <div className="min-h-dvh bg-[#f7f3ee] lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="border-b border-border bg-chocolate-900 text-chocolate-100 lg:sticky lg:top-0 lg:h-dvh lg:border-b-0">
        <div className="flex items-center justify-between gap-3 p-5 lg:block">
          <Link href="/admin" aria-label={t("title")}>
            <Logo src={business?.settings.logo_url} tone="light" />
          </Link>
          <p className="hidden text-xs uppercase tracking-[0.2em] text-gold-400 lg:mt-3 lg:block">{t("title")}</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-3" aria-label={t("title")}>
          {items.map((i) => (
            <Link
              key={i.href}
              href={i.href}
              className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-chocolate-100 hover:bg-white/10"
            >
              {tn(i.labelKey)}
            </Link>
          ))}
        </nav>
      </aside>

      <div className="min-w-0">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-white px-5 py-3">
          <div className="text-sm">
            <p className="font-semibold">{t("signedInAs", { name: user.fullName ?? user.email ?? "—" })}</p>
            <p className="text-muted">{user.roles.map((r) => tr(r)).join(", ")}</p>
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <Link href="/" className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm hover:bg-chocolate-900/5">
              <ExternalLink className="size-4" aria-hidden /> {t("toSite")}
            </Link>
            <form action={logoutAction}>
              <button type="submit" className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm hover:bg-chocolate-900/5">
                <LogOut className="size-4" aria-hidden /> {(await getTranslations("nav"))("logout")}
              </button>
            </form>
          </div>
        </header>
        <main id="main" className="p-5 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
