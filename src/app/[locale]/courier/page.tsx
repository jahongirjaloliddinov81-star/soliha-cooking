import { MapPin, Phone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/ui/status-badge";
import { CourierAction } from "@/features/kitchen/courier-actions";
import { LiveRefresh } from "@/features/orders/live-refresh";
import type { Locale } from "@/i18n/routing";
import { requirePageCapability } from "@/lib/auth/guards";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/utils";
import { getBusiness } from "@/server/business";

const fmt = (iso: string | null, locale: Locale) => (iso ? new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-UZ", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso)) : "");

export default async function CourierPage({ params }: PageProps<"/[locale]/courier">) {
  const { locale } = (await params) as { locale: Locale };
  const user = await requirePageCapability("delivery.myOrders", "/courier");
  const business = await getBusiness();
  if (!business) notFound();
  const t = await getTranslations("k");
  const to = await getTranslations("orderStatus");
  const db = await createClient();
  // RLS: couriers only see orders assigned to them.
  const { data: assigned } = await db.from("delivery_assignments").select("order_id, status, assigned_at").eq("courier_id", user.id).order("assigned_at", { ascending: false }).limit(50);
  const ids = (assigned ?? []).map((a) => a.order_id);
  const { data: orders } = ids.length
    ? await db.from("orders").select("id, order_number, customer_name, customer_phone, address_line, district, address_directions, latitude, longitude, total, payment_method, payment_status, status, scheduled_for, customer_note, order_items(product_name, quantity)").in("id", ids)
    : { data: [] };
  const active = (orders ?? []).filter((o) => !["delivered", "cancelled"].includes(o.status));
  const done = (orders ?? []).filter((o) => o.status === "delivered").slice(0, 10);

  return (
    <div className="space-y-4">
      <LiveRefresh intervalMs={20_000} />
      <h1 className="text-xl font-semibold">{t("myDeliveries")} · {active.length}</h1>
      {active.length === 0 && <p className="rounded-2xl bg-white p-6 text-center text-muted shadow-soft">{t("noAssigned")}</p>}
      {active.map((o) => {
        const mapHref = o.latitude && o.longitude ? `https://maps.google.com/?q=${o.latitude},${o.longitude}` : `https://maps.google.com/?q=${encodeURIComponent([o.address_line, o.district, "Uchqo'rg'on"].filter(Boolean).join(", "))}`;
        return (
          <article key={o.id} className="space-y-3 rounded-2xl bg-white p-4 shadow-soft">
            <header className="flex items-center justify-between gap-2">
              <p className="font-display text-2xl font-bold">#{o.order_number}</p>
              <StatusBadge status={o.status} label={to(o.status)} />
            </header>
            <p className="font-semibold">{o.customer_name}</p>
            <div className="grid grid-cols-2 gap-2">
              <a href={`tel:${o.customer_phone}`} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-ivory font-semibold"><Phone className="size-4" />{formatPhone(o.customer_phone)}</a>
              <a href={mapHref} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-ivory font-semibold"><MapPin className="size-4" />{t("openMap")}</a>
            </div>
            <p className="text-sm">{[o.address_line, o.district].filter(Boolean).join(", ")}{o.address_directions && <span className="block text-muted">{o.address_directions}</span>}</p>
            {o.scheduled_for && <p className="text-sm font-semibold">⏰ {fmt(o.scheduled_for, locale)}</p>}
            <p className="text-sm text-muted">{(o.order_items as { product_name: I18nText; quantity: number }[]).map((i) => `${i.quantity}× ${tr(i.product_name, locale)}`).join(", ")}</p>
            {o.customer_note && <p className="rounded-lg bg-gold-50 p-2 text-sm">💬 {o.customer_note}</p>}
            <p className="text-lg font-semibold">{t("collect")}: {o.payment_status === "paid" ? t("alreadyPaid") : formatMoney(o.total, locale)} <span className="text-sm font-normal text-muted">({t(`pm_${o.payment_method}` as never)})</span></p>
            <CourierAction orderId={o.id} status={o.status} />
          </article>
        );
      })}
      {done.length > 0 && (
        <section>
          <h2 className="mb-2 mt-6 text-sm font-semibold uppercase text-muted">{t("deliveredRecently")}</h2>
          <ul className="space-y-1 text-sm">{done.map((o) => <li key={o.id} className="rounded-xl bg-white px-3 py-2">#{o.order_number} · {o.customer_name}</li>)}</ul>
        </section>
      )}
    </div>
  );
}
