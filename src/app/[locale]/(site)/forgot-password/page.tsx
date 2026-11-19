import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, Container } from "@/components/ui/primitives";
import { ForgotForm } from "@/features/auth/auth-forms";
import type { Locale } from "@/i18n/routing";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("forgot"), robots: { index: false } };
}

export default async function ForgotPage({ params }: PageProps<"/[locale]/forgot-password">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("auth");
  return (
    <Container className="flex min-h-[60dvh] items-center justify-center py-16">
      <Card className="w-full max-w-md p-8 sm:p-10">
        <h1 className="mb-6 font-display text-4xl font-semibold">{t("forgot")}</h1>
        <ForgotForm />
        <p className="mt-6 text-sm text-muted">{t("forgotPhoneHint")}</p>
      </Card>
    </Container>
  );
}
