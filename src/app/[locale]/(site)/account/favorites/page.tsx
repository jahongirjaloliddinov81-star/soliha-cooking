import { getTranslations, setRequestLocale } from "next-intl/server";
import { ProductGrid } from "@/features/catalog/product-grid";
import { requirePageUser } from "@/lib/auth/guards";
import { getProducts } from "@/server/catalog";
import { getFavoriteIds } from "@/server/favorites";
import type { Locale } from "@/i18n/routing";

export default async function FavoritesPage({ params }: PageProps<"/[locale]/account/favorites">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  await requirePageUser("/account/favorites");
  const t = await getTranslations("account");
  const [favorites, products] = await Promise.all([getFavoriteIds(), getProducts()]);
  return <ProductGrid products={products.filter((p) => favorites.has(p.id))} favorites={favorites} emptyText={t("noFavorites")} />;
}
