"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Minus, Plus, ShoppingBag, Tag, Trash2 } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, Input, Textarea } from "@/components/ui/primitives";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { formatMoney, tr } from "@/lib/i18n/text";
import { checkDiscount } from "@/server/actions/checkout";
import { cart, cartSubtotal, useCart } from "./cart-store";

export function CartView() {
  const t = useTranslations("cart");
  const te = useTranslations("errors");
  const locale = useLocale() as Locale;
  const state = useCart();
  const [code, setCode] = useState(state.discountCode);
  const [discount, setDiscount] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const subtotal = cartSubtotal(state);

  if (!state.items.length) {
    return (
      <Card className="mx-auto max-w-lg p-10 text-center">
        <ShoppingBag className="mx-auto size-12 text-gold-500" aria-hidden />
        <h2 className="mt-4 font-display text-3xl font-semibold">{t("emptyTitle")}</h2>
        <p className="mt-2 text-muted">{t("emptyText")}</p>
        <Link href="/menu" className={`${buttonClasses("primary", "lg")} mt-6`}>{t("continue")}</Link>
      </Card>
    );
  }

  function applyCode() {
    const c = code.trim().toUpperCase();
    if (!c) {
      cart.setDiscountCode("");
      setDiscount(null);
      return;
    }
    start(async () => {
      const r = await checkDiscount(state.items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })), c);
      if (r.ok) {
        cart.setDiscountCode(c);
        setDiscount(r.data.discount);
        toast.success(t("codeApplied"));
      } else {
        setDiscount(null);
        cart.setDiscountCode("");
        toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
      }
    });
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_24rem]">
      <ul className="space-y-4">
        <AnimatePresence initial={false}>
          {state.items.map((i) => {
            const img = imageUrl(i.image);
            return (
              <motion.li key={i.key} layout exit={{ opacity: 0, x: -40 }} className="flex gap-4 rounded-[var(--radius-card)] border border-border bg-white p-4 shadow-soft">
                <Link href={`/product/${i.slug}`} className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-cream sm:size-28">
                  {img && <Image src={img} alt="" fill sizes="112px" className="object-cover" />}
                </Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/product/${i.slug}`} className="font-display text-xl font-semibold hover:text-burgundy-600">{tr(i.name, locale)}</Link>
                      {i.variantName && <p className="text-sm text-muted">{tr(i.variantName, locale)}</p>}
                      <p className="text-sm text-muted">{formatMoney(i.unitPrice, locale)} × {i.quantity}</p>
                    </div>
                    <button type="button" onClick={() => cart.remove(i.key)} className="inline-flex size-9 items-center justify-center rounded-full text-chocolate-400 hover:bg-red-50 hover:text-danger" aria-label={t("remove")}>
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                  <input
                    value={i.note ?? ""}
                    onChange={(e) => cart.setItemNote(i.key, e.target.value)}
                    placeholder={t("itemNote")}
                    aria-label={t("itemNote")}
                    maxLength={300}
                    className="mt-2 h-9 rounded-lg border border-border px-3 text-sm focus:border-gold-500 focus:outline-none"
                  />
                  <div className="mt-auto flex items-center justify-between pt-3">
                    <div className="inline-flex items-center rounded-pill border border-border">
                      <button type="button" onClick={() => (i.quantity > 1 ? cart.setQuantity(i.key, i.quantity - 1) : cart.remove(i.key))} className="inline-flex size-9 items-center justify-center rounded-full hover:bg-cream" aria-label={t("decrease")}>
                        <Minus className="size-4" aria-hidden />
                      </button>
                      <span className="w-8 text-center text-sm font-semibold">{i.quantity}</span>
                      <button type="button" onClick={() => cart.setQuantity(i.key, i.quantity + 1)} className="inline-flex size-9 items-center justify-center rounded-full hover:bg-cream" aria-label={t("increase")}>
                        <Plus className="size-4" aria-hidden />
                      </button>
                    </div>
                    <span className="font-semibold">{formatMoney(i.unitPrice * i.quantity, locale)}</span>
                  </div>
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <Card className="space-y-5 p-6">
          <h2 className="font-display text-2xl font-semibold">{t("summary")}</h2>
          <div>
            <label htmlFor="code" className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold"><Tag className="size-4 text-gold-600" aria-hidden />{t("discountCode")}</label>
            <div className="flex gap-2">
              <Input id="code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={32} className="h-11 uppercase" />
              <Button type="button" variant="outline" onClick={applyCode} loading={pending}>{t("apply")}</Button>
            </div>
          </div>
          <div>
            <label htmlFor="note" className="mb-1.5 block text-sm font-semibold">{t("orderNote")}</label>
            <Textarea id="note" value={state.note} onChange={(e) => cart.setNote(e.target.value)} maxLength={1000} className="min-h-20" placeholder={t("orderNotePlaceholder")} />
          </div>
          <dl className="space-y-2 border-t border-border pt-4 text-sm">
            <div className="flex justify-between"><dt>{t("subtotal")}</dt><dd className="font-semibold">{formatMoney(subtotal, locale)}</dd></div>
            {discount != null && discount > 0 && (
              <div className="flex justify-between text-success"><dt>{t("discount")}</dt><dd>−{formatMoney(discount, locale)}</dd></div>
            )}
            <p className="text-xs text-muted">{t("deliveryCalculated")}</p>
          </dl>
          <Link href="/checkout" className={`${buttonClasses("primary", "lg")} w-full`}>{t("checkout")}</Link>
          <Link href="/menu" className="block text-center text-sm font-semibold text-burgundy-600 hover:underline">{t("continue")}</Link>
        </Card>
      </aside>
    </div>
  );
}
