"use client";

import { useSyncExternalStore } from "react";
import type { I18nText } from "@/lib/i18n/text";

/**
 * Shopping cart (browser). Prices stored here are only for display — the
 * server always re-prices the cart from the database at checkout.
 * Signed-in users' carts are also synced to the database (see cart-sync.tsx).
 */
export type CartItem = {
  key: string;                 // productId:variantId
  productId: string;
  variantId: string | null;
  quantity: number;
  note?: string;
  name: I18nText;
  variantName: I18nText | null;
  unitPrice: number;
  image: string | null;
  slug: string;
};

type State = { items: CartItem[]; discountCode: string; note: string; version: number };

const KEY = "soliha-cart-v1";
const empty: State = { items: [], discountCode: "", note: "", version: 0 };
let state: State = empty;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<State>;
      state = { ...empty, ...parsed, items: Array.isArray(parsed.items) ? parsed.items.slice(0, 40) : [] };
    }
  } catch {
    state = empty;
  }
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) {
      loaded = false;
      load();
      emit();
    }
  });
}

function emit() {
  listeners.forEach((l) => l());
}

function commit(next: Omit<State, "version">) {
  state = { ...next, version: state.version + 1 };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked — cart still works for this page */
  }
  emit();
}

export const cart = {
  subscribe(l: () => void) {
    load();
    listeners.add(l);
    return () => listeners.delete(l);
  },
  get(): State {
    load();
    return state;
  },
  add(item: Omit<CartItem, "key" | "quantity">, quantity = 1) {
    const key = `${item.productId}:${item.variantId ?? ""}`;
    const items = [...cart.get().items];
    const i = items.findIndex((x) => x.key === key);
    if (i >= 0) items[i] = { ...items[i], ...item, quantity: Math.min(99, items[i].quantity + quantity) };
    else items.push({ ...item, key, quantity: Math.min(99, quantity) });
    commit({ ...state, items });
  },
  setQuantity(key: string, quantity: number) {
    const items = cart
      .get()
      .items.map((x) => (x.key === key ? { ...x, quantity: Math.max(1, Math.min(99, quantity)) } : x));
    commit({ ...state, items });
  },
  setItemNote(key: string, note: string) {
    commit({ ...state, items: cart.get().items.map((x) => (x.key === key ? { ...x, note: note.slice(0, 300) } : x)) });
  },
  remove(key: string) {
    commit({ ...state, items: cart.get().items.filter((x) => x.key !== key) });
  },
  replace(items: CartItem[]) {
    commit({ ...state, items: items.slice(0, 40) });
  },
  setDiscountCode(code: string) {
    commit({ ...state, discountCode: code.toUpperCase().slice(0, 32) });
  },
  setNote(note: string) {
    commit({ ...state, note: note.slice(0, 1000) });
  },
  clear() {
    commit({ items: [], discountCode: "", note: "" });
  },
};

const serverSnapshot = () => empty;

export function useCart() {
  return useSyncExternalStore(cart.subscribe, cart.get, serverSnapshot);
}

export function cartCount(s: State) {
  return s.items.reduce((n, i) => n + i.quantity, 0);
}

export function cartSubtotal(s: State) {
  return s.items.reduce((n, i) => n + i.unitPrice * i.quantity, 0);
}
