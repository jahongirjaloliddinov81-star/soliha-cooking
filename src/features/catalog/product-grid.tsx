import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/motion/reveal";
import type { Product } from "@/server/catalog";
import { ProductCard } from "./product-card";

export async function ProductGrid({ products, favorites, emptyText }: { products: Product[]; favorites: Set<string>; emptyText?: string }) {
  const t = await getTranslations("catalog");
  if (!products.length) {
    return (
      <div className="rounded-[var(--radius-card)] border border-dashed border-border bg-white/60 px-6 py-16 text-center">
        <p className="font-display text-2xl font-semibold">{emptyText ?? t("empty")}</p>
        <p className="mt-2 text-muted">{t("emptyHint")}</p>
      </div>
    );
  }
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {products.map((p, i) => (
        <Reveal key={p.id} delay={Math.min(i * 0.04, 0.24)}>
          <ProductCard product={p} favored={favorites.has(p.id)} priority={i < 4} />
        </Reveal>
      ))}
    </div>
  );
}
