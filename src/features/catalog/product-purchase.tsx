"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cart } from "@/features/cart/cart-store";
import { useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { formatMoney, tr } from "@/lib/i18n/text";
import { cn } from "@/lib/utils";
import type { Product } from "@/server/catalog";

export function ProductGallery({ product }: { product: Product }) {
  const locale = useLocale() as Locale;
  const tc = useTranslations("common");
  const [i, setI] = useState(0);
  const imgs = product.images.length ? product.images : [];
  const current = imageUrl(imgs[i]?.storage_path);
  return (
    <div className="lg:sticky lg:top-24">
      <div className="relative aspect-square overflow-hidden rounded-[2rem] bg-cream shadow-lift">
        <AnimatePresence mode="wait">
          {current && (
            <motion.div key={i} className="absolute inset-0" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }}>
              <Image src={current} alt={tr(imgs[i].alt ?? product.name, locale)} fill priority sizes="(min-width:1024px) 50vw, 100vw" className="object-cover" />
            </motion.div>
          )}
        </AnimatePresence>
        {product.is_demo && (
          <span className="absolute bottom-4 left-4 rounded-pill bg-white/90 px-3 py-1 text-xs font-semibold">{tc("demoProduct")}</span>
        )}
      </div>
      {imgs.length > 1 && (
        <div className="mt-4 flex gap-3 overflow-x-auto pb-1">
          {imgs.map((im, k) => {
            const src = imageUrl(im.storage_path);
            return (
              <button
                key={im.id}
                type="button"
                onClick={() => setI(k)}
                aria-label={`${k + 1} / ${imgs.length}`}
                aria-pressed={k === i}
                className={cn("relative size-20 shrink-0 overflow-hidden rounded-2xl border-2 transition-all", k === i ? "border-gold-500 shadow-gold" : "border-transparent opacity-70 hover:opacity-100")}
              >
                {src && <Image src={src} alt="" fill sizes="80px" className="object-cover" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ProductPurchase({ product, orderable }: { product: Product; orderable: boolean }) {
  const t = useTranslations("catalog");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const variants = product.variants;
  const [variantId, setVariantId] = useState<string | null>(variants.find((v) => v.is_available)?.id ?? null);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const v = variants.find((x) => x.id === variantId) ?? null;
  const unit = v ? (v.discount_price ?? v.price) : (product.discount_price ?? product.price);
  const original = v ? v.price : product.price;

  function add(goToCart: boolean) {
    if (variants.length && !v) {
      toast.error(t("chooseSize"));
      return;
    }
    cart.add(
      {
        productId: product.id,
        variantId: v?.id ?? null,
        name: product.name,
        variantName: v?.name ?? null,
        unitPrice: unit,
        image: product.images[0]?.storage_path ?? null,
        slug: product.slug,
        note: note.trim() || undefined,
      },
      qty,
    );
    toast.success(t("addedToCart", { name: tr(product.name, locale) }));
    if (goToCart) router.push("/cart");
  }

  return (
    <div className="space-y-6">
      <div className="flex items-baseline gap-3">
        <span className="font-display text-4xl font-semibold">{formatMoney(unit * qty, locale)}</span>
        {original > unit && <span className="text-lg text-muted line-through">{formatMoney(original * qty, locale)}</span>}
      </div>

      {variants.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{t("size")}</legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((x) => (
              <button
                key={x.id}
                type="button"
                disabled={!x.is_available}
                onClick={() => setVariantId(x.id)}
                aria-pressed={variantId === x.id}
                className={cn(
                  "rounded-2xl border px-4 py-3 text-left text-sm transition-all disabled:opacity-40",
                  variantId === x.id ? "border-burgundy-600 bg-burgundy-50 shadow-soft" : "border-border bg-white hover:border-gold-500",
                )}
              >
                <span className="block font-semibold">{tr(x.name, locale)}</span>
                <span className="text-muted">{formatMoney(x.discount_price ?? x.price, locale)}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <div className="inline-flex items-center rounded-pill border border-border bg-white p-1" role="group" aria-label={t("quantity")}>
          <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} className="inline-flex size-10 items-center justify-center rounded-full hover:bg-cream" aria-label="−">
            <Minus className="size-4" aria-hidden />
          </button>
          <span className="w-10 text-center font-semibold" aria-live="polite">{qty}</span>
          <button type="button" onClick={() => setQty((q) => Math.min(99, q + 1))} className="inline-flex size-10 items-center justify-center rounded-full hover:bg-cream" aria-label="+">
            <Plus className="size-4" aria-hidden />
          </button>
        </div>
      </div>

      <label className="block text-sm font-semibold">
        {t("itemNote")}
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={300}
          placeholder={t("itemNotePlaceholder")}
          className="mt-1.5 h-12 w-full rounded-xl border border-border bg-white px-4 font-normal focus:border-gold-500 focus:outline-none focus:ring-4 focus:ring-gold-500/15"
        />
      </label>

      <div className="flex flex-wrap gap-3">
        <Button size="lg" onClick={() => add(false)} disabled={!orderable}>
          <ShoppingBag className="size-4" aria-hidden /> {t("addToCart")}
        </Button>
        <Button size="lg" variant="gold" onClick={() => add(true)} disabled={!orderable}>
          {t("buyNow")}
        </Button>
      </div>
      {!orderable && <p className="text-sm font-semibold text-danger">{t("notOrderable")}</p>}
    </div>
  );
}
