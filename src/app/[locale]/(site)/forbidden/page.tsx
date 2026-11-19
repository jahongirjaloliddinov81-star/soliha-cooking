import { ShieldX } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/primitives";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";

export const metadata = { robots: { index: false } };

export default async function ForbiddenPage({ params }: PageProps<"/[locale]/forbidden">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("errors");
  return (
    <Container className="flex min-h-[60dvh] flex-col items-center justify-center py-20 text-center">
      <ShieldX className="size-12 text-burgundy-600" aria-hidden />
      <h1 className="mt-6 font-display text-4xl font-semibold">{t("forbidden")}</h1>
      <Button asChild className="mt-8" variant="outline">
        <Link href="/">{t("goHome")}</Link>
      </Button>
    </Container>
  );
}
