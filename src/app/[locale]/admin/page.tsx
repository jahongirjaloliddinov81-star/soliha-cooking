import { getTranslations } from "next-intl/server";
import { StatusBadge } from "@/components/ui/status-badge";
import { BarList, ColumnChart } from "@/features/admin/charts";
import { PageHeader, Stat, Table, Td } from "@/features/admin/bits";
import { AdminCard } from "@/features/admin/ui";
import { LiveRefresh } from "@/features/orders/live-refresh";
import { Link } from "@/i18n/navigation";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { fmtDateTime, staffPage } from "@/server/admin/page";

type Stats = {
  total_orders: number; today_orders: number; pending_orders: number; active_orders: number; completed_orders: number; cancelled_orders: number;
  total_revenue: number; today_revenue: number; total_customers: number; pending_custom_cakes: number; upcoming_reservations: number;
  daily: { date: string; orders: number; revenue: number }[];
  monthly: { month: string; orders: number; revenue: number }[];
  best_sellers: { name: I18nText; quantity: number; revenue: number }[];
  revenue_by_category: { name: I18nText; revenue: number }[];
};

const compact = (v: number) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}k` : String(v));

export default async function AdminOverviewPage({ params }: PageProps<"/[locale]/admin">) {
  const { locale, db, business, t } = await staffPage(params, "dashboard.view", "/admin");
  const to = await getTranslations("orderStatus");
  const trs = await getTranslations("reservationStatus");
  const tc = await getTranslations("customCakeStatus");
  const money = (v: number) => formatMoney(v, locale);

  const [statsRes, recent, reservations, cakes, messages] = await Promise.all([
    db.rpc("admin_dashboard_stats", { p_business: business.id }),
    db.from("orders").select("id, order_number, customer_name, total, status, created_at, fulfillment, is_demo").eq("business_id", business.id).order("created_at", { ascending: false }).limit(8),
    db.from("reservations").select("id, reservation_number, customer_name, guests, starts_at, status").eq("business_id", business.id).gte("starts_at", new Date().toISOString()).in("status", ["pending", "confirmed"]).order("starts_at").limit(5),
    db.from("custom_cake_requests").select("id, request_number, customer_name, required_at, status").eq("business_id", business.id).in("status", ["new", "under_review", "waiting_customer", "accepted"]).order("required_at").limit(5),
    db.from("contact_messages").select("id", { count: "exact", head: true }).eq("business_id", business.id).is("handled_at", null),
  ]);
  const s = statsRes.data as Stats | null;

  return (
    <div className="space-y-6">
      <LiveRefresh intervalMs={60_000} />
      <PageHeader title={t("overview")} subtitle={t("overviewHint")} />

      {s ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label={t("todayOrders")} value={s.today_orders} hint={`${t("totalOrders")}: ${s.total_orders}`} />
            <Stat label={t("todayRevenue")} value={money(s.today_revenue)} hint={`${t("totalRevenue")}: ${money(s.total_revenue)}`} />
            <Stat label={t("pendingOrders")} value={s.pending_orders} tone={s.pending_orders ? "warn" : undefined} hint={`${t("activeOrders")}: ${s.active_orders}`} />
            <Stat label={t("completedOrders")} value={s.completed_orders} hint={`${t("cancelledOrders")}: ${s.cancelled_orders}`} />
            <Stat label={t("customers")} value={s.total_customers} />
            <Stat label={t("pendingCakes")} value={s.pending_custom_cakes} tone={s.pending_custom_cakes ? "warn" : undefined} />
            <Stat label={t("upcomingReservations")} value={s.upcoming_reservations} />
            <Stat label={t("newMessages")} value={messages.count ?? 0} tone={messages.count ? "warn" : undefined} />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <AdminCard title={t("dailyRevenue")}>
              <ColumnChart
                title={t("dailyRevenue")}
                points={s.daily.map((d) => ({ label: d.date.slice(5), value: d.revenue, display: `${money(d.revenue)} · ${d.orders} ${t("ordersShort")}` }))}
                formatAxis={compact}
                tableLabels={{ label: t("date"), value: t("revenue"), show: t("showTable") }}
                emptyText={t("noData")}
              />
            </AdminCard>
            <AdminCard title={t("monthlyRevenue")}>
              <ColumnChart
                title={t("monthlyRevenue")}
                points={s.monthly.map((m) => ({ label: m.month.slice(2), value: m.revenue, display: `${money(m.revenue)} · ${m.orders} ${t("ordersShort")}` }))}
                formatAxis={compact}
                tableLabels={{ label: t("month"), value: t("revenue"), show: t("showTable") }}
                emptyText={t("noData")}
              />
            </AdminCard>
            <AdminCard title={t("bestSellers")}>
              <BarList
                title={t("bestSellers")}
                rows={s.best_sellers.map((b) => ({ label: tr(b.name, locale), value: b.quantity, display: `${b.quantity} · ${money(b.revenue)}` }))}
                emptyText={t("noData")}
                tableLabels={{ label: t("product"), value: t("quantity"), show: t("showTable") }}
              />
            </AdminCard>
            <AdminCard title={t("revenueByCategory")}>
              <BarList
                title={t("revenueByCategory")}
                rows={s.revenue_by_category.map((b) => ({ label: tr(b.name, locale), value: b.revenue, display: money(b.revenue) }))}
                emptyText={t("noData")}
                tableLabels={{ label: t("category"), value: t("revenue"), show: t("showTable") }}
              />
            </AdminCard>
          </div>
        </>
      ) : (
        <AdminCard><p className="text-muted">{t("statsUnavailable")}</p></AdminCard>
      )}

      <AdminCard title={t("recentOrders")} actions={<Link href="/admin/orders" className="text-sm font-semibold text-burgundy-600 hover:underline">{t("viewAll")}</Link>}>
        <Table head={[t("number"), t("customer"), t("total"), t("status"), t("created")]} empty={!recent.data?.length} emptyText={t("noOrders")}>
          {recent.data?.map((o) => (
            <tr key={o.id} className="hover:bg-ivory">
              <Td><Link href={`/admin/orders/${o.id}`} className="font-semibold text-burgundy-700 hover:underline">{o.order_number}</Link>{o.is_demo && <span className="ml-1 text-[10px] uppercase text-gold-700">{t("demo")}</span>}</Td>
              <Td>{o.customer_name}</Td>
              <Td className="tabular-nums">{money(o.total)}</Td>
              <Td><StatusBadge status={o.status} label={to(o.status)} /></Td>
              <Td className="text-muted">{fmtDateTime(o.created_at, locale)}</Td>
            </tr>
          ))}
        </Table>
      </AdminCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <AdminCard title={t("upcomingReservations")} actions={<Link href="/admin/reservations" className="text-sm font-semibold text-burgundy-600 hover:underline">{t("viewAll")}</Link>}>
          {reservations.data?.length ? (
            <ul className="divide-y divide-border text-sm">
              {reservations.data.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                  <span><b>{fmtDateTime(r.starts_at, locale)}</b> · {r.customer_name} · {t("guestsN", { n: r.guests })}</span>
                  <StatusBadge status={r.status} label={trs(r.status)} />
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">{t("noReservations")}</p>}
        </AdminCard>
        <AdminCard title={t("pendingCakes")} actions={<Link href="/admin/custom-cakes" className="text-sm font-semibold text-burgundy-600 hover:underline">{t("viewAll")}</Link>}>
          {cakes.data?.length ? (
            <ul className="divide-y divide-border text-sm">
              {cakes.data.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                  <Link href={`/admin/custom-cakes/${c.id}`} className="hover:underline"><b>{c.request_number}</b> · {c.customer_name} · {fmtDateTime(c.required_at, locale)}</Link>
                  <StatusBadge status={c.status} label={tc(c.status)} />
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">{t("noCakes")}</p>}
        </AdminCard>
      </div>
    </div>
  );
}
