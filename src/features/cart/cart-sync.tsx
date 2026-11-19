"use client";

import { useEffect, useRef } from "react";
import { hydrateCartItems, loadServerCart, saveServerCart } from "@/server/actions/cart";
import { cart, type CartItem } from "./cart-store";

/**
 * Keeps the browser cart and the signed-in user's saved cart in sync:
 * on sign-in the two are merged; afterwards every change is saved (debounced).
 * Also refreshes names/prices so the cart never shows stale prices for long.
 */
export function CartSync({ signedIn }: { signedIn: boolean }) {
  const ready = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const local = cart.get().items;
      const remote = signedIn ? ((await loadServerCart()) ?? []) : [];
      const merged = new Map<string, { productId: string; variantId: string | null; quantity: number }>();
      for (const i of [...remote, ...local]) {
        const key = `${i.productId}:${i.variantId ?? ""}`;
        const prev = merged.get(key);
        merged.set(key, { ...i, quantity: Math.max(prev?.quantity ?? 0, i.quantity) });
      }
      if (merged.size) {
        const fresh = await hydrateCartItems([...merged.values()]);
        if (cancelled) return;
        const notes = new Map(local.map((i) => [i.key, i.note]));
        cart.replace(
          fresh.map((f) => {
            const key = `${f.productId}:${f.variantId ?? ""}`;
            return { ...f, key, note: notes.get(key) } satisfies CartItem;
          }),
        );
      }
      ready.current = true;
    })();
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  useEffect(() => {
    if (!signedIn) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = cart.subscribe(() => {
      if (!ready.current) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        void saveServerCart(cart.get().items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })));
      }, 800);
    });
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [signedIn]);

  return null;
}
