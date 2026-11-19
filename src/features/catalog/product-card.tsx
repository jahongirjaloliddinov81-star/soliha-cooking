"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Plus } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { cart } from "@/features/cart/cart-store";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { formatMoney, tr } from "@/lib/i18n/text";
import { cn } from "@/lib/utils";
import type { Product } from "@/server/catalog";
import { FavoriteButton } from "./product-bits";
import { effectivePrice } from "./price";

/** Product card: soft image well, pill badges, bold name, price and two clear actions. */
export function ProductCard({ product, favored, priority }: { product: Product; favored: boolean; priority?: boolean }) {
  const t = useTranslations("catalog");
  const tc = useTranslations("common");
  const locale = useLocale() as Locale;
  const reduce = useReducedMotion();
  const price = effectivePrice(product);
  const img = imageUrl(product.images[0]?.storage_path);
  const img2 = imageUrl(product.images[1]?.storage_path);
  const name = tr(product.name, locale);
  const orderable = product.is_available && product.is_orderable_online && !(product.track_stock && (product.stock_quantity ?? 0) <= 0);
  const discounted = price.current < price.original;
  const href = `/product/${product.slug}`;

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
      whileHover={reduce ? undefined : { y: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 24 }}
      className="group relative flex h-full flex-col rounded-[1.75rem] bg-white p-3 shadow-[0_1px_0_rgb(26_26_26/0.04)] transition-shadow duration-500 hover:shadow-lift"
    >
      <Link href={href} className="relative block aspect-square overflow-hidden rounded-[1.35rem] bg-blush-50">
        {img ? (
          <>
            <Image
              src={img}
              alt={name}
              fill
              priority={priority}
              sizes="(min-width:1280px) 22vw, (min-width:768px) 30vw, 50vw"
              className={cn("object-cover transition-all duration-700 ease-[var(--ease-luxe)] group-hover:scale-[1.06]", img2 && "group-hover:opacity-0")}
            />
            {img2 && <Image src={img2} alt="" fill sizes="(min-width:1280px) 22vw, 50vw" className="scale-105 object-cover opacity-0 transition-all duration-700 group-hover:scale-100 group-hover:opacity-100" />}
          </>
        ) : (
          <div className="flex h-full items-center justify-center font-display text-2xl font-black text-gold-500/70">SOLIHA</div>
        )}
        <div className="absolute left-2.5 right-12 top-2.5 flex flex-wrap gap-1">
          {product.is_new && <span className="rounded-full bg-gold-500 px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-wide text-chocolate-900">{t("new")}</span>}
          {discounted && <span className="rounded-full bg-chocolate-900 px-2.5 py-1 text-[0.68rem] font-bold text-white">-{Math.round((1 - price.current / price.original) * 100)}%</span>}
          {product.is_featured && !product.is_new && <span className="rounded-full bg-white/95 px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-wide text-chocolate-900">{t("hit")}</span>}
          {product.is_demo && <span className="rounded-full bg-white/95 px-2.5 py-1 text-[0.68rem] font-semibold text-chocolate-600">{tc("demoBadge")}</span>}
        </div>
        {!orderable && (
          <span className="absolute inset-x-2.5 bottom-2.5 rounded-full bg-white/95 py-1.5 text-center text-xs font-bold text-danger">{t("unavailable")}</span>
        )}
      </Link>
      <FavoriteButton productId={product.id} initial={favored} className="absolute right-5 top-5" />

      <div className="flex flex-1 flex-col px-2 pb-1 pt-4">
        <h3 className="text-base font-extrabold leading-snug sm:text-lg">
          <Link href={href} className="hover:text-gold-700">{name}</Link>
        </h3>
        {product.short_description && <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-chocolate-400">{tr(product.short_description, locale)}</p>}
        <div className="mt-auto pt-4">
          <p className="flex flex-wrap items-baseline gap-x-2">
            {price.from && <span className="text-xs font-semibold text-chocolate-400">{t("from")}</span>}
            <span className="whitespace-nowrap font-display text-lg font-black sm:text-xl">{formatMoney(price.current, locale)}</span>
            {discounted && <s className="whitespace-nowrap text-xs text-chocolate-300 sm:text-sm">{formatMoney(price.original, locale)}</s>}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <Link href={href} className="pill h-10 min-w-0 flex-1 justify-center px-3 text-sm sm:h-11">
              {t("details")}
            </Link>
            <button
              type="button"
              onClick={add}
              disabled={!orderable}
              className="pill-gold size-10 shrink-0 sm:size-11 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label={t("addToCart")}
            >
              <Plus className="size-5" aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
