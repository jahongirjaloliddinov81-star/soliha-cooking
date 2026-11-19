import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { z } from "zod";
import { buttonClasses } from "@/components/ui/button";
import { Card, Container } from "@/components/ui/primitives";
import { QuoteResponse } from "@/features/cafe/quote-response";
import { LiveRefresh } from "@/features/orders/live-refresh";
import { StatusTimeline } from "@/features/orders/status-timeline";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { formatMoney } from "@/lib/i18n/text";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

type Tracked = {
  request_number: string; status: string; required_at: string; fulfillment: string; created_at: string;
  quoted_price: number | null; quoted_prep_minutes: number | null; quote_note: string | null; order_token: string | null;
  history: { status: string; at: string }[];
} & Record<string, string | number | null | unknown>;

export default async function CustomCakeTrackingPage({ params, searchParams }: PageProps<"/[locale]/custom-cake/[token]">) {
  const { locale, token } = (await params) as { locale: Locale; token: string };
  setRequestLocale(locale);
  if (!z.uuid().safeParse(token).success) notFound();
  const sp = await searchParams;
  const t = await getTranslations("customCake");
  const ts = await getTranslations("customCakeStatus");
  const { data } = await (await createClient()).rpc("track_custom_cake", { p_token: token });
  const r = data as Tracked | null;
  if (!r) notFound();
  const fmt = new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { timeZone: "Asia/Tashkent", dateStyle: "medium", timeStyle: "short" });
  const flow = ["new", "under_review", "quoted", "accepted", "in_production", "ready", "delivered"];
  const ended = ["rejected", "cancelled"].includes(r.status);
  const last = ended ? [...r.history].reverse().find((h) => !["rejected", "cancelled"].includes(h.status))?.status ?? "new" : r.status === "waiting_customer" ? "under_review" : r.status;
  const times = Object.fromEntries(r.history.map((h) => [h.status, fmt.format(new Date(h.at))]));
  const specKeys = ["cake_type", "shape", "size", "flavor", "filling", "cream_type", "decoration_style", "main_colors", "inscription", "event_type"] as const;

  return (
    <Container className="py-12 sm:py-16">
      <LiveRefresh active={!ended && r.status !== "delivered"} intervalMs={30_000} />
      {sp.new === "1" && (
        <div className="mx-auto mb-10 max-w-2xl rounded-[2rem] bg-white p-8 text-center shadow-lift" role="status">
          <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden />
          <h1 className="mt-4 font-display text-4xl font-semibold">{t("receivedTitle")}</h1>
          <p className="mt-2 text-muted">{t("receivedText", { number: r.request_number })}</p>
          <p className="mt-3 text-sm text-chocolate-600">{t("saveLink")}</p>
        </div>
      )}
      <div className="grid gap-8 lg:grid-cols-[1fr_24rem]">
        <Card className="p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-600">{t("request")}</p>
          <h2 className="mt-2 font-display text-4xl font-semibold">#{r.request_number}</h2>
          <p className="mt-1 text-sm text-muted">{t("requiredAt")}: {fmt.format(new Date(r.required_at))}</p>

          {r.status === "quoted" && r.quoted_price != null && (
            <div className="mt-8 rounded-[1.5rem] border-2 border-gold-300 bg-gold-50 p-6">
              <p className="text-sm font-semibold text-gold-800">{t("quoteReady")}</p>
              <p className="mt-2 font-display text-5xl font-semibold">{formatMoney(r.quoted_price, locale)}</p>
              {r.quote_note && <p className="mt-3 text-chocolate-700">{r.quote_note}</p>}
              <div className="mt-6"><QuoteResponse token={token} /></div>
            </div>
          )}
          {r.quoted_price != null && r.status !== "quoted" && !ended && (
            <p className="mt-6 rounded-2xl bg-cream p-4">{t("agreedPrice")}: <strong>{formatMoney(r.quoted_price, locale)}</strong></p>
          )}

          <div className="mt-8">
            <StatusTimeline steps={flow.map((k) => ({ key: k, label: ts(k as never) }))} current={last} cancelled={ended} cancelledLabel={ts(r.status as never)} times={times} />
          </div>
          {r.order_token && (
            <Link href={`/order/${r.order_token}`} className={`${buttonClasses("outline", "md")} mt-8`}>{t("viewOrder")}</Link>
          )}
        </Card>
        <Card className="h-fit p-6">
          <h3 className="font-display text-2xl font-semibold">{t("details")}</h3>
          <dl className="mt-4 space-y-2 text-sm">
            {specKeys.map((k) => r[k] ? (
              <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{t(`spec.${k}`)}</dt><dd className="text-right font-semibold">{String(r[k])}</dd></div>
            ) : null)}
            {r.weight_grams ? <div className="flex justify-between gap-4"><dt className="text-muted">{t("weight")}</dt><dd className="font-semibold">{Number(r.weight_grams) / 1000} kg</dd></div> : null}
            {r.portions ? <div className="flex justify-between gap-4"><dt className="text-muted">{t("portions")}</dt><dd className="font-semibold">{String(r.portions)}</dd></div> : null}
          </dl>
        </Card>
      </div>
    </Container>
  );
}
