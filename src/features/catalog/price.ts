import type { Product } from "@/server/catalog";

/** Lowest current price of a product (shared by server pages and client cards). */
export function effectivePrice(p: Pick<Product, "price" | "discount_price" | "variants">) {
  const options = p.variants.filter((v) => v.is_available);
  if (options.length) {
    const best = options.reduce((m, v) => ((v.discount_price ?? v.price) < (m.discount_price ?? m.price) ? v : m));
    return { original: best.price, current: best.discount_price ?? best.price, from: options.length > 1, variant: options[0] };
  }
  return { original: p.price, current: p.discount_price ?? p.price, from: false, variant: null };
}
