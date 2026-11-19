"use client";

import Script from "next/script";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { cartCount, useCart } from "@/features/cart/cart-store";
import { usePathname, useRouter } from "@/i18n/navigation";
import { getWebApp, TELEGRAM_SDK_URL } from "./telegram-sdk";

const back = () => window.history.back();

/**
 * Inside the Telegram Mini App: tell Telegram we're ready, wire its Back button to
 * browser history and show Telegram's own big button on the cart ("Checkout").
 */
export function TelegramBridge() {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("cart");
  const count = cartCount(useCart());
  const [ready, setReady] = useState(false);
  const toCheckout = useRef(() => router.push("/checkout"));

  const setup = useCallback(() => {
    const wa = getWebApp();
    if (!wa) return;
    wa.ready();
    wa.expand();
    wa.BackButton.offClick(back);
    wa.BackButton.onClick(back);
    if (pathname === "/" || window.history.length <= 1) wa.BackButton.hide();
    else wa.BackButton.show();
  }, [pathname]);

  useEffect(() => setup(), [setup]);

  useEffect(() => {
    const wa = getWebApp();
    if (!wa || !ready) return;
    const go = toCheckout.current;
    if (pathname === "/cart" && count > 0) {
      wa.MainButton.setText(t("checkout"));
      wa.MainButton.setParams?.({ color: "#721F35", text_color: "#FFFFFF" });
      wa.MainButton.onClick(go);
      wa.MainButton.show();
    } else {
      wa.MainButton.hide();
    }
    return () => wa.MainButton.offClick(go);
  }, [pathname, count, ready, t]);

  return (
    <Script
      src={TELEGRAM_SDK_URL}
      strategy="afterInteractive"
      onReady={() => {
        setup();
        setReady(true);
      }}
    />
  );
}
