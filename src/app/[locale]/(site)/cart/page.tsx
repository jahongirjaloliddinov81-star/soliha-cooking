import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Container } from "@/components/ui/primitives";
import { CartView } from "@/features/cart/cart-view";
import type { Locale } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/cart">): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: "cart" });
  return pageMetadata({ path: "/cart", locale, title: t("title"), noindex: true });
}

export default async function CartPage({ params }: PageProps<"/[locale]/cart">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("cart");
  return (
    <Container className="py-12 sm:py-16">
      <h1 className="mb-10 font-display text-5xl font-semibold">{t("title")}</h1>
      <CartView />
    </Container>
  );
}
