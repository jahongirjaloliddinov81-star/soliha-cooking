import { getTranslations } from "next-intl/server";
import { StatusBadge } from "@/components/ui/status-badge";
import { DemoTag, FilterBar, FilterField, PageHeader, Pager, Table, Td, fieldCls, qs } from "@/features/admin/bits";
import { LiveRefresh } from "@/features/orders/live-refresh";
import { Link } from "@/i18n/navigation";
import { formatMoney } from "@/lib/i18n/text";
import { formatPhone, cn } from "@/lib/utils";
import { dayRange, fmtDateTime, likeSafe, one, pageOf, PAGE_SIZE, staffPage } from "@/server/admin/page";

const STATUSES = ["received", "pending_confirmation", "confirmed", "preparing", "ready", "handed_to_courier", "on_the_way", "delivered", "picked_up", "cancelled"] as const;

export default async function AdminOrdersPage({ params, searchParams }: PageProps<"/[locale]/admin/orders">) {
  const { locale, db, business, t } = await staffPage(params, "orders.manage", "/admin/orders");
  const sp = await searchParams;
  const to = await getTranslations("orderStatus");
  const f = { status: one(sp.status), q: one(sp.q), date: one(sp.date), fulfillment: one(sp.fulfillment), payment: one(sp.payment) };
  const { page, from, to: end } = pageOf(sp);

  let q = db
    .from("orders")
    .select("id, order_number, customer_name, customer_phone, total, status, payment_status, payment_method, fulfillment, scheduled_for, created_at, is_demo, source")
    .eq("business_id", business.id)
    .order("created_at", { ascending: false })
    .range(from, end + 1);
  if (f.status === "active") q = q.in("status", ["received", "pending_confirmation", "confirmed", "preparing", "ready", "handed_to_courier", "on_the_way"]);
  else if (STATUSES.includes(f.status as never)) q = q.eq("status", f.status);
  if (f.fulfillment === "delivery" || f.fulfillment === "pickup") q = q.eq("fulfillment", f.fulfillment);
  if (["unpaid", "paid", "refunded"].includes(f.payment)) q = q.eq("payment_status", f.payment);
  if (/^\d{4}-\d{2}-\d{2}$/.test(f.date)) {
    const r = dayRange(f.date);
    q = q.gte("created_at", r.from).lt("created_at", r.to);
  }
  const s = likeSafe(f.q);
  if (s) q = q.or(`order_number.ilike.%${s}%,customer_name.ilike.%${s}%,customer_phone.ilike.%${s.replace(/\D/g, "") || s}%`);
  const { data } = await q;
  const rows = data?.slice(0, PAGE_SIZE) ?? [];

  return (
    <div>
      <LiveRefresh intervalMs={20_000} />
      <PageHeader title={t("orders")} subtitle={t("ordersHint")} />
      <FilterBar resetHref="/admin/orders" applyLabel={t("apply")} resetLabel={t("reset")}>
        <FilterField label={t("search")}>
          <input name="q" defaultValue={f.q} placeholder={t("searchOrders")} className={cn(fieldCls, "w-56")} />
        </FilterField>
        <FilterField label={t("status")}>
          <select name="status" defaultValue={f.status} className={fieldCls}>
            <option value="">{t("all")}</option>
            <option value="active">{t("activeOrders")}</option>
            {STATUSES.map((s) => <option key={s} value={s}>{to(s)}</option>)}
          </select>
        </FilterField>
        <FilterField label={t("fulfillment")}>
          <select name="fulfillment" defaultValue={f.fulfillment} className={fieldCls}>
            <option value="">{t("all")}</option>
            <option value="delivery">{t("delivery")}</option>
            <option value="pickup">{t("pickup")}</option>
          </select>
        </FilterField>
        <FilterField label={t("payment")}>
          <select name="payment" defaultValue={f.payment} className={fieldCls}>
            <option value="">{t("all")}</option>
            <option value="unpaid">{t("pay_unpaid")}</option>
            <option value="paid">{t("pay_paid")}</option>
            <option value="refunded">{t("pay_refunded")}</option>
          </select>
        </FilterField>
        <FilterField label={t("date")}>
          <input type="date" name="date" defaultValue={f.date} className={fieldCls} />
        </FilterField>
      </FilterBar>

      <Table head={[t("number"), t("customer"), t("fulfillment"), t("total"), t("payment"), t("status"), t("created")]} empty={!rows.length} emptyText={t("noOrders")}>
        {rows.map((o) => {
          const isNew = o.status === "received" || o.status === "pending_confirmation";
          return (
            <tr key={o.id} className={cn("hover:bg-ivory", isNew && "bg-gold-50")}>
              <Td>
                <Link href={`/admin/orders/${o.id}`} className="font-semibold text-burgundy-700 hover:underline">{o.order_number}</Link>
                {isNew && <span className="ml-2 rounded-full bg-burgundy-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">{t("new")}</span>}
                <DemoTag show={o.is_demo} label={t("demo")} />
              </Td>
              <Td>{o.customer_name}<span className="block text-xs text-muted">{formatPhone(o.customer_phone)}</span></Td>
              <Td>{o.fulfillment === "delivery" ? t("delivery") : t("pickup")}{o.scheduled_for && <span className="block text-xs text-muted">⏰ {fmtDateTime(o.scheduled_for, locale)}</span>}</Td>
              <Td className="tabular-nums font-semibold">{formatMoney(o.total, locale)}</Td>
              <Td className="text-xs">{t(`pay_${o.payment_status}` as never)}<span className="block text-muted">{t(`pm_${o.payment_method}` as never)}</span></Td>
              <Td><StatusBadge status={o.status} label={to(o.status)} /></Td>
              <Td className="text-xs text-muted">{fmtDateTime(o.created_at, locale)}</Td>
            </tr>
          );
        })}
      </Table>
      <Pager page={page} hasNext={(data?.length ?? 0) > PAGE_SIZE} base={`/admin/orders${qs(f)}`} prevLabel={t("prev")} nextLabel={t("next")} />
    </div>
  );
}
