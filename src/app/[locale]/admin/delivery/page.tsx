import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/ui/status-badge";
import { PageHeader, Table, Td } from "@/features/admin/bits";
import { CourierSelect } from "@/features/admin/orders";
import { ActionButton, ActionForm, AdminCard, I18nField, Toggle } from "@/features/admin/ui";
import { Link } from "@/i18n/navigation";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { deleteZone, saveDeliverySettings, saveZone } from "@/server/actions/admin/operations";
import { fmtDateTime, staffPage } from "@/server/admin/page";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
type Zone = { id: string; name: I18nText; description: I18nText | null; fee: number; min_order_amount: number | null; free_delivery_threshold: number | null; eta_minutes: number; is_active: boolean; sort_order: number; is_demo: boolean };

function ZoneFields({ z, t }: { z?: Zone; t: (k: string) => string }) {
  const k = z?.id ?? "new";
  return (
    <div className="space-y-3">
      <I18nField name="name" label={t("name")} value={z?.name} required maxLength={120} />
      <div className="grid gap-3 sm:grid-cols-4">
        <div><Label htmlFor={`fee-${k}`}>{t("deliveryFee")} *</Label><Input id={`fee-${k}`} name="fee" inputMode="numeric" required defaultValue={z?.fee ?? ""} /></div>
        <div><Label htmlFor={`min-${k}`}>{t("minOrder")}</Label><Input id={`min-${k}`} name="min_order_amount" inputMode="numeric" defaultValue={z?.min_order_amount ?? ""} /></div>
        <div><Label htmlFor={`free-${k}`}>{t("freeFrom")}</Label><Input id={`free-${k}`} name="free_delivery_threshold" inputMode="numeric" defaultValue={z?.free_delivery_threshold ?? ""} /></div>
        <div><Label htmlFor={`eta-${k}`}>{t("etaMinutes")}</Label><Input id={`eta-${k}`} name="eta_minutes" type="number" defaultValue={z?.eta_minutes ?? 60} /></div>
      </div>
      <Toggle name="is_active" label={t("active")} defaultChecked={z?.is_active ?? true} />
    </div>
  );
}

export default async function AdminDeliveryPage({ params }: PageProps<"/[locale]/admin/delivery">) {
  const { locale, db, business, t, user } = await staffPage(params, "orders.manage", "/admin/delivery");
  const to = await getTranslations("orderStatus");
  const canConfigure = user.roles.some((r) => r === "admin" || r === "super_admin");
  const s = business.settings;
  const [zones, orders, couriers] = await Promise.all([
    db.from("delivery_zones").select("*").eq("business_id", business.id).order("sort_order"),
    db.from("orders").select("id, order_number, customer_name, address_line, district, status, scheduled_for, created_at, delivery_assignments(courier_id, status)")
      .eq("business_id", business.id).eq("fulfillment", "delivery").in("status", ["confirmed", "preparing", "ready", "handed_to_courier", "on_the_way"]).order("created_at"),
    db.from("staff_members").select("user_id, display_name").eq("business_id", business.id).eq("role", "delivery").eq("is_active", true),
  ]);
  const cs = (couriers.data ?? []).map((c) => ({ id: c.user_id, name: c.display_name ?? "—" }));
  const tt = t as unknown as (k: string) => string;
  const hours = (s.delivery_hours ?? {}) as Record<string, { open?: string; close?: string; closed?: boolean }>;

  return (
    <div className="space-y-6">
      <PageHeader title={t("delivery")} subtitle={t("deliveryHint")} />
      <AdminCard title={t("activeDeliveries")}>
        <Table head={[t("number"), t("customer"), t("address"), t("status"), t("courier")]} empty={!orders.data?.length} emptyText={t("noDeliveries")}>
          {orders.data?.map((o) => {
            const a = (Array.isArray(o.delivery_assignments) ? o.delivery_assignments[0] : o.delivery_assignments) as { courier_id: string } | null;
            return (
              <tr key={o.id}>
                <Td><Link href={`/admin/orders/${o.id}`} className="font-semibold text-burgundy-700 hover:underline">{o.order_number}</Link>{o.scheduled_for && <span className="block text-xs text-muted">⏰ {fmtDateTime(o.scheduled_for, locale)}</span>}</Td>
                <Td>{o.customer_name}</Td>
                <Td className="text-sm">{[o.address_line, o.district].filter(Boolean).join(", ")}</Td>
                <Td><StatusBadge status={o.status} label={to(o.status)} /></Td>
                <Td className="min-w-48"><CourierSelect orderId={o.id} current={a?.courier_id ?? null} couriers={cs} /></Td>
              </tr>
            );
          })}
        </Table>
        {!cs.length && <p className="mt-3 text-sm text-muted">{t("noCouriersHint")}</p>}
      </AdminCard>

      {canConfigure && (
        <>
          <AdminCard title={t("deliverySettings")}>
            <ActionForm action={saveDeliverySettings} success={t("saved")} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <Toggle name="ordering_enabled" label={t("orderingEnabled")} defaultChecked={s.ordering_enabled} />
                <Toggle name="delivery_enabled" label={t("deliveryEnabled")} defaultChecked={s.delivery_enabled} />
                <Toggle name="pickup_enabled" label={t("pickupEnabled")} defaultChecked={s.pickup_enabled} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div><Label htmlFor="ds-min">{t("minOrder")}</Label><Input id="ds-min" name="min_order_amount" inputMode="numeric" defaultValue={s.min_order_amount ?? 0} /></div>
                <div><Label htmlFor="ds-free">{t("freeFrom")}</Label><Input id="ds-free" name="free_delivery_threshold" inputMode="numeric" defaultValue={s.free_delivery_threshold ?? ""} /></div>
                <div><Label htmlFor="ds-prep">{t("defaultPrep")}</Label><Input id="ds-prep" name="default_prep_minutes" type="number" defaultValue={s.default_prep_minutes ?? 60} /></div>
              </div>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">{t("deliveryHours")}</legend>
                <p className="mb-2 text-xs text-muted">{t("deliveryHoursHint")}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {DAYS.map((d) => (
                    <div key={d} className="flex items-center gap-2 text-sm">
                      <span className="w-12 font-semibold">{t(`day_${d}` as never)}</span>
                      <input type="time" name={`dh_${d}_open`} defaultValue={hours[d]?.open ?? ""} aria-label={`${t(`day_${d}` as never)} ${t("opens")}`} className="h-9 rounded-lg border border-border px-2" />
                      <input type="time" name={`dh_${d}_close`} defaultValue={hours[d]?.close ?? ""} aria-label={`${t(`day_${d}` as never)} ${t("closes")}`} className="h-9 rounded-lg border border-border px-2" />
                      <label className="flex items-center gap-1 text-xs"><input type="checkbox" name={`dh_${d}_closed`} defaultChecked={!!hours[d]?.closed} />{t("closed")}</label>
                    </div>
                  ))}
                </div>
              </fieldset>
              <Button type="submit">{t("save")}</Button>
            </ActionForm>
          </AdminCard>

          <AdminCard title={t("zones")}>
            <ul className="mb-6 space-y-3">
              {(zones.data as Zone[] | null)?.map((z) => (
                <li key={z.id} className="rounded-xl border border-border">
                  <details>
                    <summary className="flex cursor-pointer list-none flex-wrap justify-between gap-2 p-3">
                      <span className="font-semibold">{tr(z.name, locale)}{!z.is_active && <span className="ml-2 text-xs text-muted">({t("inactive")})</span>}</span>
                      <span className="text-sm text-muted">{formatMoney(z.fee, locale)} · ~{z.eta_minutes} {t("min")}</span>
                    </summary>
                    <div className="border-t border-border p-3">
                      <ActionForm action={saveZone.bind(null, z.id)} success={t("saved")} className="space-y-3">
                        <ZoneFields z={z} t={tt} />
                        <Button type="submit" size="sm">{t("save")}</Button>
                      </ActionForm>
                      <ActionButton size="sm" variant="ghost" className="mt-2 text-burgundy-700" action={deleteZone.bind(null, z.id)} confirm={t("confirmDelete")} success={t("deleted")}>{t("delete")}</ActionButton>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
            <h3 className="mb-3 font-semibold">{t("addZone")}</h3>
            <ActionForm action={saveZone.bind(null, null)} success={t("saved")} resetOnSuccess className="space-y-3">
              <ZoneFields t={tt} />
              <Button type="submit">{t("addZone")}</Button>
            </ActionForm>
          </AdminCard>
        </>
      )}
    </div>
  );
}
