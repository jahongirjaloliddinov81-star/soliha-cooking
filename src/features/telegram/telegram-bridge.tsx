"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useCallback, useEffect } from "react";
import { getWebApp, TELEGRAM_SDK_URL } from "./telegram-sdk";

const back = () => window.history.back();

/** Inside the Telegram Mini App: tell Telegram we're ready and wire its Back button to browser history. */
export function TelegramBridge() {
  const pathname = usePathname();
  const setup = useCallback(() => {
    const wa = getWebApp();
    if (!wa) return;
    wa.ready();
    wa.expand();
    wa.BackButton.offClick(back);
    wa.BackButton.onClick(back);
    const isHome = /^\/(ru\/?)?$/.test(window.location.pathname);
    if (isHome || window.history.length <= 1) wa.BackButton.hide();
    else wa.BackButton.show();
  }, []);

  useEffect(() => setup(), [pathname, setup]);

  return <Script src={TELEGRAM_SDK_URL} strategy="afterInteractive" onReady={setup} />;
}
