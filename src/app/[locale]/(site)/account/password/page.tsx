import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/primitives";
import { ChangePasswordForm } from "@/features/auth/auth-forms";
import { requirePageUser } from "@/lib/auth/guards";
import type { Locale } from "@/i18n/routing";
import { redirect } from "@/i18n/navigation";

export default async function PasswordPage({ params }: PageProps<"/[locale]/account/password">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const user = await requirePageUser("/account/password");
  // Customers sign in with Telegram/Google and have no password; only staff accounts do.
  if (!user.roles.length) redirect({ href: "/account", locale });
  const t = await getTranslations("auth");
  return (
    <Card className="max-w-lg p-6">
      <h2 className="mb-5 font-display text-2xl font-semibold">{t("changePassword")}</h2>
      <ChangePasswordForm />
    </Card>
  );
}
