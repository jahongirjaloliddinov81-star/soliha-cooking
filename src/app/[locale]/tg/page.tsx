import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import type { Locale } from "@/i18n/routing";
import { TelegramEntry } from "@/features/telegram/telegram-entry";

export const metadata: Metadata = { title: "SOLIHA COOKING", robots: { index: false, follow: false } };

/** Telegram Mini App entry: verifies Telegram on the server, signs in, then opens the requested page. */
export default async function TelegramAppPage({ params, searchParams }: PageProps<"/[locale]/tg">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const to = (await searchParams).to;
  return <TelegramEntry to={typeof to === "string" ? to : "/"} />;
}
