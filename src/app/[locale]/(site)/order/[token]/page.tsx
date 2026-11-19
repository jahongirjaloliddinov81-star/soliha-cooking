import { CheckCircle2, Copy } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { z } from "zod";
import { buttonClasses } from "@/components/ui/button";
import { Card, Container } from "@/components/ui/primitives";
import { LiveRefresh } from "@/features/orders/live-refresh";
import { ReorderButton } from "@/features/orders/reorder-button";
import { StatusTimeline } from "@/features/orders/status-timeline";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getSessionUser } from "@/lib/auth/guards";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

type Tracked = {
  order_number: string; status: string; fulfillment: "delivery" | "pickup"; scheduled_for: string | null;
  estimated_ready_at: string | null; subtotal: number; discount_amount: number; delivery_fee: number; total: number;
  payment_method: string; created_at: string;
  items: { name: I18nText; variant: I18nText | null; quantity: number; unit_price: number; line_total: number }[];
  history: { status: string; at: string }[];
};

/** Public order tracking by unguessable token (works for guests). */
export default async function OrderTrackingPage({ params, searchParams }: PageProps<"/[locale]/order/[token]">) {
  const { locale, token } = (await params) as { locale: Locale; token: string };
  setRequestLocale(locale);
  if (!z.uuid().safeParse(token).success) notFound();
  const sp = await searchParams;
  const t = await getTranslations("tracking");
  const ts = await getTranslations("orderStatus");
  const tco = await getTranslations("checkout");
  const supabase = await createClient();
  const { data } = await supabase.rpc("track_order", { p_token: token });
  const o = data as Tracked | null;
  if (!o) notFound();
  const user = await getSessionUser();

  const fmt = new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { timeZone: "Asia/Tashkent", dateStyle: "medium", timeStyle: "short" });
  const flow =
    o.fulfillment === "delivery"
      ? ["received", "confirmed", "preparing", "ready", "handed_to_courier", "on_the_way", "delivered"]
      : ["received", "confirmed", "preparing", "ready", "picked_up"];
  const times = Object.fromEntries(o.history.map((h) => [h.status, fmt.format(new Date(h.at))]));
  const closed = ["delivered", "picked_up", "cancelled"].includes(o.status);
  const cancelled = o.status === "cancelled";
  const lastBeforeCancel = cancelled ? [...o.history].reverse().find((h) => h.status !== "cancelled")?.status ?? "received" : o.status;

  return (
    <Container className="py-12 sm:py-16">
      <LiveRefresh table={user ? "orders" : undefined} filter={user ? `tracking_token=eq.${token}` : undefined} active={!closed} />
      {sp.new === "1" && (
        <div className="mx-auto mb-10 max-w-2xl rounded-[2rem] bg-white p-8 text-center shadow-lift" role="status">
          <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden />
          <h1 className="mt-4 font-display text-4xl font-semibold">{t("thanksTitle")}</h1>
          <p className="mt-2 text-muted">{t("thanksText", { number: o.order_number })}</p>
          <p className="mt-4 flex items-center justify-center gap-2 text-sm text-chocolate-600"><Copy className="size-4" aria-hidden />{t("saveLink")}</p>
        </div>
      )}
      <div className="grid gap-8 lg:grid-cols-[1fr_24rem]">
        <Card className="p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-600">{t("order")}</p>
          <h2 className="mt-2 font-display text-4xl font-semibold">#{o.order_number}</h2>
          <p className="mt-1 text-sm text-muted">{fmt.format(new Date(o.created_at))}</p>
          <div className="mt-8">
            <StatusTimeline
              steps={flow.map((k) => ({ key: k, label: ts(k as never) }))}
              current={lastBeforeCancel}
              cancelled={cancelled}
              cancelledLabel={ts("cancelled")}
              times={times}
            />
          </div>
          {!closed && o.estimated_ready_at && (
            <p className="mt-8 rounded-2xl bg-cream p-4 text-sm">
              {o.scheduled_for ? t("scheduledFor") : t("expected")}: <strong>{fmt.format(new Date(o.scheduled_for ?? o.estimated_ready_at))}</strong>
            </p>
          )}
        </Card>
        <Card className="h-fit space-y-4 p-6">
          <h3 className="font-display text-2xl font-semibold">{t("items")}</h3>
          <ul className="space-y-2 text-sm">
            {o.items.map((i, k) => (
              <li key={k} className="flex justify-between gap-3">
                <span>{tr(i.name, locale)}{i.variant && <span className="text-muted"> · {tr(i.variant, locale)}</span>} × {i.quantity}</span>
                <span className="font-semibold">{formatMoney(i.line_total, locale)}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1 border-t border-border pt-3 text-sm">
            {o.discount_amount > 0 && <div className="flex justify-between text-success"><dt>{tco("discount")}</dt><dd>−{formatMoney(o.discount_amount, locale)}</dd></div>}
            {o.fulfillment === "delivery" && <div className="flex justify-between"><dt>{tco("deliveryFee")}</dt><dd>{formatMoney(o.delivery_fee, locale)}</dd></div>}
            <div className="flex justify-between font-display text-xl font-semibold"><dt>{tco("total")}</dt><dd>{formatMoney(o.total, locale)}</dd></div>
          </dl>
          <p className="text-sm text-muted">{tco("paymentMethod")}: {o.payment_method === "cash" ? tco("cash") : o.payment_method === "card_on_delivery" ? tco("card") : tco("online")}</p>
          {closed && <ReorderButton token={token} />}
          <Link href="/menu" className={`${buttonClasses("outline", "md")} w-full`}>{t("continueShopping")}</Link>
        </Card>
      </div>
    </Container>
  );
}
