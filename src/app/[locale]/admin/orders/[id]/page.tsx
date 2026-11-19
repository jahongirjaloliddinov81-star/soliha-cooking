import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Input, Label, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { DemoTag, PageHeader } from "@/features/admin/bits";
import { CourierSelect, OrderStatusControls, PaymentSelect } from "@/features/admin/orders";
import { ActionForm, AdminCard } from "@/features/admin/ui";
import { LiveRefresh } from "@/features/orders/live-refresh";
import { Link } from "@/i18n/navigation";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { formatPhone } from "@/lib/utils";
import { addInternalNote, updateDeliveryInfo } from "@/server/actions/admin/orders";
import { fmtDateTime, staffPage, toLocalInput } from "@/server/admin/page";

export default async function AdminOrderPage({ params }: PageProps<"/[locale]/admin/orders/[id]">) {
  const { locale, db, business, t } = await staffPage(params, "orders.manage", "/admin/orders");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const to = await getTranslations("orderStatus");

  const { data: o } = await db.from("orders").select("*").eq("id", id).eq("business_id", business.id).maybeSingle();
  if (!o) notFound();
  const [items, history, assignment, couriers, zones, notes, ticket] = await Promise.all([
    db.from("order_items").select("*").eq("order_id", id).order("created_at"),
    db.from("order_status_history").select("*").eq("order_id", id).order("created_at"),
    db.from("delivery_assignments").select("*").eq("order_id", id).maybeSingle(),
    db.from("staff_members").select("user_id, display_name").eq("business_id", business.id).eq("role", "delivery").eq("is_active", true),
    db.from("delivery_zones").select("id, name").eq("business_id", business.id).order("sort_order"),
    db.from("internal_notes").select("id, body, created_at, author_id").eq("entity_type", "order").eq("entity_id", id).order("created_at", { ascending: false }),
    db.from("kitchen_tickets").select("kitchen_note, accepted_at").eq("order_id", id).maybeSingle(),
  ]);
  const money = (v: number) => formatMoney(v, locale);
  const zoneName = zones.data?.find((z) => z.id === o.delivery_zone_id);

  return (
    <div className="space-y-6">
      <LiveRefresh intervalMs={15_000} />
      <PageHeader
        title={`${t("order")} ${o.order_number}`}
        subtitle={<>{fmtDateTime(o.created_at, locale)} · {t(`src_${o.source}` as never)}<DemoTag show={o.is_demo} label={t("demo")} /></>}
        actions={
          <>
            <Link href={`/admin/orders/${o.id}/receipt`} className="inline-flex h-11 items-center rounded-pill border border-chocolate-900/15 bg-white px-5 text-sm font-semibold hover:border-gold-500">{t("printReceipt")}</Link>
            <Link href="/admin/orders" className="inline-flex h-11 items-center rounded-pill px-4 text-sm hover:bg-white">← {t("orders")}</Link>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <AdminCard title={<span className="flex items-center gap-3">{t("status")} <StatusBadge status={o.status} label={to(o.status)} /></span>}>
            <OrderStatusControls orderId={o.id} status={o.status} fulfillment={o.fulfillment} />
            {o.cancel_reason && <p className="mt-3 text-sm text-burgundy-700">{t("cancelReason")}: {o.cancel_reason}</p>}
          </AdminCard>

          <AdminCard title={t("items")}>
            <ul className="divide-y divide-border">
              {items.data?.map((i) => (
                <li key={i.id} className="flex justify-between gap-3 py-2 text-sm">
                  <span>
                    <b>{i.quantity} ×</b> {tr(i.product_name as I18nText, locale)}
                    {i.variant_name && <span className="text-muted"> · {tr(i.variant_name as I18nText, locale)}</span>}
                    {i.note && <span className="block text-xs text-muted">{i.note}</span>}
                  </span>
                  <span className="tabular-nums">{money(i.line_total)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
              <div className="flex justify-between"><dt>{t("subtotal")}</dt><dd className="tabular-nums">{money(o.subtotal)}</dd></div>
              {o.discount_amount > 0 && <div className="flex justify-between text-success"><dt>{t("discount")}</dt><dd className="tabular-nums">−{money(o.discount_amount)}</dd></div>}
              {o.delivery_fee > 0 && <div className="flex justify-between"><dt>{t("deliveryFee")}</dt><dd className="tabular-nums">{money(o.delivery_fee)}</dd></div>}
              {o.tax_amount > 0 && <div className="flex justify-between"><dt>{t("tax")}</dt><dd className="tabular-nums">{money(o.tax_amount)}</dd></div>}
              <div className="flex justify-between text-base font-semibold"><dt>{t("total")}</dt><dd className="tabular-nums">{money(o.total)}</dd></div>
            </dl>
            {o.customer_note && <p className="mt-3 rounded-xl bg-gold-50 p-3 text-sm"><b>{t("customerNote")}:</b> {o.customer_note}</p>}
            {ticket.data?.kitchen_note && <p className="mt-2 rounded-xl bg-ivory p-3 text-sm"><b>{t("kitchenNote")}:</b> {ticket.data.kitchen_note}</p>}
          </AdminCard>

          {o.fulfillment === "delivery" && (
            <AdminCard title={t("deliveryInfo")}>
              <ActionForm action={updateDeliveryInfo.bind(null, o.id)} success={t("saved")} className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2"><Label htmlFor="address_line">{t("address")}</Label><Input id="address_line" name="address_line" defaultValue={o.address_line ?? ""} maxLength={300} /></div>
                <div><Label htmlFor="district">{t("district")}</Label><Input id="district" name="district" defaultValue={o.district ?? ""} /></div>
                <div>
                  <Label htmlFor="delivery_zone_id">{t("zone")}</Label>
                  <select id="delivery_zone_id" name="delivery_zone_id" defaultValue={o.delivery_zone_id ?? ""} className="h-11 w-full rounded-xl border border-border bg-white px-3 text-sm">
                    <option value="">—</option>
                    {zones.data?.map((z) => <option key={z.id} value={z.id}>{tr(z.name as I18nText, locale)}</option>)}
                  </select>
                </div>
                <div><Label htmlFor="customer_phone">{t("phone")}</Label><Input id="customer_phone" name="customer_phone" defaultValue={o.customer_phone} /></div>
                <div><Label htmlFor="scheduled_for">{t("scheduledFor")}</Label><Input id="scheduled_for" type="datetime-local" name="scheduled_for" defaultValue={toLocalInput(o.scheduled_for)} /></div>
                <div className="sm:col-span-2"><Label htmlFor="address_directions">{t("directions")}</Label><Textarea id="address_directions" name="address_directions" defaultValue={o.address_directions ?? ""} maxLength={500} /></div>
                <div><Button type="submit">{t("save")}</Button></div>
              </ActionForm>
            </AdminCard>
          )}

          <AdminCard title={t("history")}>
            <ol className="space-y-2 text-sm">
              {history.data?.map((h) => (
                <li key={h.id} className="flex flex-wrap gap-x-3">
                  <span className="text-muted tabular-nums">{fmtDateTime(h.created_at, locale)}</span>
                  <span>{h.from_status ? `${to(h.from_status)} → ` : ""}<b>{to(h.to_status)}</b></span>
                  <span className="text-xs text-muted">({h.channel})</span>
                  {h.note && <span className="w-full text-xs text-muted">{h.note}</span>}
                </li>
              ))}
            </ol>
          </AdminCard>
        </div>

        <div className="space-y-6">
          <AdminCard title={t("customer")}>
            <p className="font-semibold">{o.customer_name}</p>
            <a href={`tel:${o.customer_phone}`} className="text-burgundy-700 hover:underline">{formatPhone(o.customer_phone)}</a>
            {o.customer_email && <p className="text-sm text-muted">{o.customer_email}</p>}
            {o.customer_id && <Link href={`/admin/customers/${o.customer_id}`} className="mt-2 block text-sm font-semibold text-burgundy-600 hover:underline">{t("customerProfile")} →</Link>}
            <dl className="mt-4 space-y-1 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted">{t("fulfillment")}</dt><dd>{o.fulfillment === "delivery" ? t("delivery") : t("pickup")}</dd></div>
              {o.fulfillment === "delivery" && <div className="flex justify-between gap-3"><dt className="text-muted">{t("address")}</dt><dd className="text-right">{[o.address_line, o.district, zoneName && tr(zoneName.name as I18nText, locale)].filter(Boolean).join(", ")}</dd></div>}
              {o.scheduled_for && <div className="flex justify-between gap-3"><dt className="text-muted">{t("scheduledFor")}</dt><dd>{fmtDateTime(o.scheduled_for, locale)}</dd></div>}
              {o.estimated_ready_at && <div className="flex justify-between gap-3"><dt className="text-muted">{t("estimatedReady")}</dt><dd>{fmtDateTime(o.estimated_ready_at, locale)}</dd></div>}
              <div className="flex justify-between gap-3"><dt className="text-muted">{t("paymentMethod")}</dt><dd>{t(`pm_${o.payment_method}` as never)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">{t("tracking")}</dt><dd><Link href={`/order/${o.tracking_token}`} className="text-burgundy-600 hover:underline" target="_blank">{t("open")}</Link></dd></div>
            </dl>
          </AdminCard>

          <AdminCard title={t("payment")}>
            <PaymentSelect orderId={o.id} current={o.payment_status} />
          </AdminCard>

          {o.fulfillment === "delivery" && (
            <AdminCard title={t("courier")}>
              <CourierSelect orderId={o.id} current={assignment.data?.courier_id ?? null} couriers={(couriers.data ?? []).map((c) => ({ id: c.user_id, name: c.display_name ?? "—" }))} />
              {assignment.data && <p className="mt-2 text-xs text-muted">{t(`ds_${assignment.data.status}` as never)} · {fmtDateTime(assignment.data.assigned_at, locale)}</p>}
            </AdminCard>
          )}

          <AdminCard title={t("internalNotes")}>
            <ActionForm action={addInternalNote.bind(null, "order", o.id)} success={t("saved")} resetOnSuccess className="space-y-2">
              <Textarea name="body" required maxLength={4000} placeholder={t("notePlaceholder")} aria-label={t("internalNotes")} />
              <Button type="submit" size="sm">{t("addNote")}</Button>
            </ActionForm>
            <ul className="mt-4 space-y-3 text-sm">
              {notes.data?.map((n) => (
                <li key={n.id} className="rounded-xl bg-ivory p-3">
                  <p className="whitespace-pre-wrap">{n.body}</p>
                  <p className="mt-1 text-xs text-muted">{fmtDateTime(n.created_at, locale)}</p>
                </li>
              ))}
            </ul>
          </AdminCard>
        </div>
      </div>
    </div>
  );
}
