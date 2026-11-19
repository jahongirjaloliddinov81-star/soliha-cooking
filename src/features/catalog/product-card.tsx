"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { Eye, ShoppingBag } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Badge } from "@/components/ui/primitives";
import { cart } from "@/features/cart/cart-store";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { tr } from "@/lib/i18n/text";
import { cn } from "@/lib/utils";
import type { Product } from "@/server/catalog";
import { FavoriteButton, Price, Rating } from "./product-bits";

export function effectivePrice(p: Pick<Product, "price" | "discount_price" | "variants">) {
  const options = p.variants.filter((v) => v.is_available);
  if (options.length) {
    const best = options.reduce((m, v) => ((v.discount_price ?? v.price) < (m.discount_price ?? m.price) ? v : m));
    return { original: best.price, current: best.discount_price ?? best.price, from: options.length > 1, variant: options[0] };
  }
  return { original: p.price, current: p.discount_price ?? p.price, from: false, variant: null };
}

/** Premium product card with a subtle 3D tilt (disabled for reduced motion / touch). */
export function ProductCard({ product, favored, priority }: { product: Product; favored: boolean; priority?: boolean }) {
  const t = useTranslations("catalog");
  const tc = useTranslations("common");
  const locale = useLocale() as Locale;
  const reduce = useReducedMotion();
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const rx = useSpring(useTransform(my, [0, 1], [5, -5]), { stiffness: 200, damping: 20 });
  const ry = useSpring(useTransform(mx, [0, 1], [-6, 6]), { stiffness: 200, damping: 20 });
  const price = effectivePrice(product);
  const img = imageUrl(product.images[0]?.storage_path);
  const img2 = imageUrl(product.images[1]?.storage_path);
  const name = tr(product.name, locale);
  const orderable = product.is_available && product.is_orderable_online && !(product.track_stock && (product.stock_quantity ?? 0) <= 0);
  const discounted = price.current < price.original;

  function add() {
    const v = product.variants.length ? product.variants.find((x) => x.is_available) : null;
    cart.add({
      productId: product.id,
      variantId: v?.id ?? null,
      name: product.name,
      variantName: v?.name ?? null,
      unitPrice: v ? (v.discount_price ?? v.price) : (product.discount_price ?? product.price),
      image: product.images[0]?.storage_path ?? null,
      slug: product.slug,
    });
    toast.success(t("addedToCart", { name }), { description: v ? tr(v.name, locale) : undefined });
  }

  return (
    <motion.article
      style={reduce ? undefined : { rotateX: rx, rotateY: ry, transformPerspective: 900 }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width);
        my.set((e.clientY - r.top) / r.height);
      }}
      onPointerLeave={() => {
        mx.set(0.5);
        my.set(0.5);
      }}
      className="group relative flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-border bg-white shadow-soft transition-shadow duration-500 hover:shadow-lift"
    >
      <Link href={`/product/${product.slug}`} className="relative block aspect-[4/3.4] overflow-hidden bg-cream">
        {img ? (
          <>
            <Image
              src={img}
              alt={name}
              fill
              priority={priority}
              sizes="(min-width:1280px) 25vw, (min-width:768px) 33vw, (min-width:480px) 50vw, 100vw"
              className={cn("object-cover transition-all duration-700 ease-[var(--ease-luxe)] group-hover:scale-105", img2 && "group-hover:opacity-0")}
            />
            {img2 && (
              <Image src={img2} alt="" fill sizes="(min-width:1280px) 25vw, 50vw" className="scale-105 object-cover opacity-0 transition-all duration-700 group-hover:scale-100 group-hover:opacity-100" />
            )}
          </>
        ) : (
          <div className="flex h-full items-center justify-center font-display text-3xl text-gold-500/60">SOLIHA</div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-chocolate-950/30 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {product.is_new && <Badge tone="gold">{t("new")}</Badge>}
          {discounted && <Badge tone="burgundy">-{Math.round((1 - price.current / price.original) * 100)}%</Badge>}
          {product.is_demo && <Badge className="bg-white/90">{tc("demoBadge")}</Badge>}
        </div>
      </Link>
      <FavoriteButton productId={product.id} initial={favored} className="absolute right-3 top-3" />

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-2xl font-semibold leading-tight">
            <Link href={`/product/${product.slug}`} className="hover:text-burgundy-600">
              {name}
            </Link>
          </h3>
        </div>
        {product.short_description && <p className="mt-1.5 line-clamp-2 text-sm text-muted">{tr(product.short_description, locale)}</p>}
        <div className="mt-2 flex items-center gap-3">
          <Rating value={product.rating_avg} count={product.rating_count} />
          <span className={cn("text-xs font-semibold", orderable ? "text-success" : "text-danger")}>
            {orderable ? t("available") : t("unavailable")}
          </span>
        </div>
        <div className="mt-auto flex items-center justify-between gap-2 pt-4">
          <Price current={price.current} original={price.original} from={price.from} />
          <div className="flex gap-2">
            <Link
              href={`/product/${product.slug}`}
              className="inline-flex size-10 items-center justify-center rounded-full border border-border text-chocolate-700 transition-colors hover:border-gold-500 hover:text-burgundy-600"
              aria-label={t("viewDetails")}
            >
              <Eye className="size-4" aria-hidden />
            </Link>
            <button
              type="button"
              onClick={add}
              disabled={!orderable}
              className="inline-flex size-10 items-center justify-center rounded-full bg-burgundy-600 text-white shadow-soft transition-all hover:-translate-y-0.5 hover:bg-burgundy-700 hover:shadow-lift disabled:cursor-not-allowed disabled:opacity-40"
              aria-label={t("addToCart")}
            >
              <ShoppingBag className="size-4" aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
