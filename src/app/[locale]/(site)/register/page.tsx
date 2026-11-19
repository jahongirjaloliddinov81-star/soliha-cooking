import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, Container } from "@/components/ui/primitives";
import { RegisterForm } from "@/features/auth/auth-forms";
import type { Locale } from "@/i18n/routing";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("registerTitle"), robots: { index: false } };
}

export default async function RegisterPage({ params, searchParams }: PageProps<"/[locale]/register">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("auth");
  const { next } = await searchParams;
  return (
    <Container className="flex min-h-[70dvh] items-center justify-center py-16">
      <Card className="w-full max-w-md p-8 sm:p-10">
        <h1 className="font-display text-4xl font-semibold">{t("registerTitle")}</h1>
        <p className="mb-8 mt-2 text-muted">{t("registerSubtitle")}</p>
        <RegisterForm next={typeof next === "string" ? next : undefined} />
      </Card>
    </Container>
  );
}
