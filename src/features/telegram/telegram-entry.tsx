"use client";

import Script from "next/script";
import { Loader2, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { getWebApp, TELEGRAM_SDK_URL } from "./telegram-sdk";

type State = { kind: "loading" } | { kind: "notTelegram" } | { kind: "notLinked" } | { kind: "waiting" } | { kind: "error" };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Signs the Telegram user in (server-verified init data) and opens the requested page. */
export function TelegramEntry({ to }: { to: string }) {
  const t = useTranslations("tgapp");
  const [state, setState] = useState<State>({ kind: "loading" });

  const signIn = useCallback(async (): Promise<"ok" | "notLinked" | "error"> => {
    const wa = getWebApp();
    if (!wa) return "error";
    const res = await fetch("/api/telegram/webapp-auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ initData: wa.initData, to }),
    }).catch(() => null);
    const json = (await res?.json().catch(() => null)) as { ok?: boolean; url?: string; reason?: string } | null;
    if (json?.ok && json.url) {
      window.location.replace(json.url);
      return "ok";
    }
    return json?.reason === "not_linked" ? "notLinked" : "error";
  }, [to]);

  const onSdk = useCallback(async () => {
    const wa = getWebApp();
    if (!wa) return setState({ kind: "notTelegram" });
    wa.ready();
    wa.expand();
    wa.setHeaderColor?.("#FFFFFF");
    wa.setBackgroundColor?.("#FFFFFF");
    const r = await signIn();
    if (r !== "ok") setState({ kind: r === "notLinked" ? "notLinked" : "error" });
  }, [signIn]);

  // Share the phone number with the bot (Telegram's own dialog), then try again.
  const shareContact = () => {
    const wa = getWebApp();
    if (!wa?.requestContact) return;
    wa.requestContact(async (sent) => {
      if (!sent) return;
      setState({ kind: "waiting" });
      for (let i = 0; i < 6; i++) {
        await sleep(1500);
        const r = await signIn();
        if (r === "ok") return;
      }
      setState({ kind: "error" });
    });
  };

  const loginHref = `/login?next=${encodeURIComponent(to)}`;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-white px-6 text-center">
      <Script src={TELEGRAM_SDK_URL} strategy="afterInteractive" onReady={() => void onSdk()} onError={() => setState({ kind: "notTelegram" })} />
      <span className="inline-flex flex-col leading-none text-chocolate-900" aria-label="SOLIHA COOKING">
        <span className="font-display text-3xl font-semibold tracking-[0.18em]">SOLIHA</span>
        <span className="mt-1 text-[0.7rem] font-bold tracking-[0.55em] text-gold-500">COOKING</span>
      </span>

      {(state.kind === "loading" || state.kind === "waiting") && (
        <p className="flex items-center gap-2 text-muted" role="status">
          <Loader2 className="size-4 animate-spin" aria-hidden /> {state.kind === "waiting" ? t("waiting") : t("loading")}
        </p>
      )}

      {state.kind === "notLinked" && (
        <div className="max-w-sm space-y-4">
          <h1 className="font-display text-3xl font-semibold">{t("linkTitle")}</h1>
          <p className="text-muted">{t("linkText")}</p>
          <Button size="lg" className="w-full" onClick={shareContact}>
            <Send className="size-4" aria-hidden /> {t("shareContact")}
          </Button>
          <a href={loginHref} className="block text-sm font-semibold text-burgundy-600 hover:underline">{t("loginOnSite")}</a>
        </div>
      )}

      {(state.kind === "notTelegram" || state.kind === "error") && (
        <div className="max-w-sm space-y-4">
          <p className="text-muted">{state.kind === "error" ? t("error") : t("notTelegram")}</p>
          <a href={state.kind === "error" ? loginHref : to} className="inline-flex h-11 items-center justify-center rounded-pill bg-primary px-6 font-semibold text-primary-foreground">
            {t("continue")}
          </a>
        </div>
      )}
    </div>
  );
}
