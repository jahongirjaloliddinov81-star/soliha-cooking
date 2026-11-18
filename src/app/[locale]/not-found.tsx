import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/primitives";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("errors");
  return (
    <Container className="flex min-h-[70dvh] flex-col items-center justify-center py-20 text-center">
      <p className="font-display text-8xl font-semibold text-gold-gradient">404</p>
      <h1 className="mt-4 font-display text-4xl font-semibold">{t("notFoundTitle")}</h1>
      <p className="mt-3 max-w-md text-muted">{t("notFoundBody")}</p>
      <Button asChild className="mt-8">
        <Link href="/">{t("goHome")}</Link>
      </Button>
    </Container>
  );
}
