import { ExternalLink, LogOut } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { TelegramBridgeIfApp } from "@/features/telegram/telegram-app-only";
import { Logo } from "@/components/brand/logo";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { AdminAlerts } from "@/features/admin/admin-alerts";
import { AdminNavLinks } from "@/features/admin/nav-links";
import { adminNav } from "@/features/admin/navigation";
import { createClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { requirePageCapability } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { logoutAction } from "@/server/actions/auth";
import { getBusiness } from "@/server/business";
import type { Locale } from "@/i18n/routing";

export const metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children, params }: LayoutProps<"/[locale]/admin">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  // Server-side gate for the whole dashboard (each page/action re-checks too).
  const user = await requirePageCapability("dashboard.view", "/admin");
  const business = await getBusiness();
  const t = await getTranslations("admin");
  const tn = await getTranslations("adminNav");
  const tr = await getTranslations("roles");
  const db = await createClient();
  const badge = async (table: string, build: (q: any) => any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!business) return 0;
    const { count } = await build(db.from(table).select("id", { count: "exact", head: true }).eq("business_id", business.id));
    return count ?? 0;
  };
  const [newOrders, newCakes, pendingRes, newMessages, newCatering, newApps] = await Promise.all([
    can(user.roles, "orders.manage") ? badge("orders", (q) => q.in("status", ["received", "pending_confirmation"])) : 0,
    can(user.roles, "customCakes.manage") ? badge("custom_cake_requests", (q) => q.in("status", ["new", "accepted"])) : 0,
    can(user.roles, "reservations.manage") ? badge("reservations", (q) => q.eq("status", "pending")) : 0,
    can(user.roles, "messages.view") ? badge("contact_messages", (q) => q.is("handled_at", null)) : 0,
    can(user.roles, "orders.manage") ? badge("catering_requests", (q) => q.eq("status", "new")) : 0,
    can(user.roles, "content.manage") ? badge("job_applications", (q) => q.eq("status", "new")) : 0,
  ]);
  const badges: Record<string, number> = { "/admin/orders": newOrders, "/admin/custom-cakes": newCakes, "/admin/reservations": pendingRes, "/admin/messages": newMessages, "/admin/catering": newCatering, "/admin/careers": newApps };
  const items = adminNav.filter((i) => can(user.roles, i.capability)).map((i) => ({ href: i.href, icon: i.icon, label: tn(i.labelKey as never), badge: badges[i.href] }));

  return (
    <div className="min-h-dvh bg-[#f7f3ee] lg:grid lg:grid-cols-[260px_1fr]">
      <TelegramBridgeIfApp />
      <aside className="border-b border-border bg-chocolate-900 text-chocolate-100 lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:border-b-0">
        <div className="flex items-center justify-between gap-3 p-5 lg:block">
          <Link href="/" aria-label="SOLIHA COOKING">
            <Logo src={business?.settings.logo_url} tone="light" />
          </Link>
          <p className="hidden text-xs uppercase tracking-[0.2em] text-gold-400 lg:mt-3 lg:block">{t("title")}</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-3" aria-label={t("title")}>
          <AdminNavLinks items={items} />
        </nav>
      </aside>

      <div className="min-w-0">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-white px-5 py-3">
          <div className="text-sm">
            <p className="font-semibold">{t("signedInAs", { name: user.fullName ?? user.email ?? "—" })}</p>
            <p className="text-muted">{user.roles.map((r) => tr(r)).join(", ")}</p>
          </div>
          <div className="flex items-center gap-2">
            {business && <AdminAlerts businessId={business.id} />}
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
