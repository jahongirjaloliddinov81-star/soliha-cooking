import { getTranslations, setRequestLocale } from "next-intl/server";
import { Container } from "@/components/ui/primitives";
import { AccountNav } from "@/features/account/account-nav";
import { redirect } from "@/i18n/navigation";
import { requirePageUser } from "@/lib/auth/guards";
import { logoutAction } from "@/server/actions/auth";
import type { Locale } from "@/i18n/routing";

export const metadata = { robots: { index: false, follow: false } };

export default async function AccountLayout({ children, params }: LayoutProps<"/[locale]/account">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const user = await requirePageUser("/account");
  if (!user.onboarded) redirect({ href: { pathname: "/welcome", query: { next: "/account" } }, locale });
  const t = await getTranslations("account");
  const tn = await getTranslations("nav");
  return (
    <Container className="py-10 sm:py-14">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-600">{t("eyebrow")}</p>
          <h1 className="mt-2 font-display text-5xl font-semibold">{t("hello", { name: user.fullName?.split(" ")[0] ?? "" })}</h1>
        </div>
        <form action={logoutAction}>
          <button type="submit" className="rounded-pill border border-border px-4 py-2 text-sm font-semibold hover:border-burgundy-600 hover:text-burgundy-600">{tn("logout")}</button>
        </form>
      </div>
      <div className="grid gap-8 lg:grid-cols-[15rem_1fr]">
        <AccountNav showPassword={user.roles.length > 0} />
        <div className="min-w-0">{children}</div>
      </div>
    </Container>
  );
}
