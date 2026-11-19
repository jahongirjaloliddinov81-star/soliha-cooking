import { getTranslations } from "next-intl/server";
import { StatusBadge } from "@/components/ui/status-badge";
import { DemoTag, FilterBar, FilterField, PageHeader, Pager, Table, Td, fieldCls, qs } from "@/features/admin/bits";
import { LiveRefresh } from "@/features/orders/live-refresh";
import { Link } from "@/i18n/navigation";
import { formatMoney } from "@/lib/i18n/text";
import { cn, formatPhone } from "@/lib/utils";
import { fmtDateTime, likeSafe, one, pageOf, PAGE_SIZE, staffPage } from "@/server/admin/page";

const STATUSES = ["new", "under_review", "waiting_customer", "quoted", "accepted", "in_production", "ready", "delivered", "rejected", "cancelled"] as const;

export default async function AdminCakesPage({ params, searchParams }: PageProps<"/[locale]/admin/custom-cakes">) {
  const { locale, db, business, t } = await staffPage(params, "customCakes.manage", "/admin/custom-cakes");
  const sp = await searchParams;
  const tc = await getTranslations("customCakeStatus");
  const f = { status: one(sp.status), q: one(sp.q) };
  const { page, from, to } = pageOf(sp);
  let q = db.from("custom_cake_requests")
    .select("id, request_number, customer_name, customer_phone, required_at, status, quoted_price, cake_type, event_type, fulfillment, created_at, is_demo, custom_cake_images(count)")
    .eq("business_id", business.id).order("created_at", { ascending: false }).range(from, to + 1);
  if (f.status === "open") q = q.in("status", ["new", "under_review", "waiting_customer", "quoted", "accepted", "in_production"]);
  else if (STATUSES.includes(f.status as never)) q = q.eq("status", f.status);
  const s = likeSafe(f.q);
  if (s) q = q.or(`request_number.ilike.%${s}%,customer_name.ilike.%${s}%,customer_phone.ilike.%${s}%`);
  const { data } = await q;
  const rows = data?.slice(0, PAGE_SIZE) ?? [];
  return (
    <div>
      <LiveRefresh intervalMs={30_000} />
      <PageHeader title={t("customCakes")} subtitle={t("customCakesHint")} />
      <FilterBar resetHref="/admin/custom-cakes" applyLabel={t("apply")} resetLabel={t("reset")}>
        <FilterField label={t("search")}><input name="q" defaultValue={f.q} className={cn(fieldCls, "w-56")} /></FilterField>
        <FilterField label={t("status")}>
          <select name="status" defaultValue={f.status} className={fieldCls}>
            <option value="">{t("all")}</option>
            <option value="open">{t("openRequests")}</option>
            {STATUSES.map((x) => <option key={x} value={x}>{tc(x)}</option>)}
          </select>
        </FilterField>
      </FilterBar>
      <Table head={[t("number"), t("customer"), t("cake"), t("requiredAt"), t("price"), t("status"), t("created")]} empty={!rows.length} emptyText={t("noCakes")}>
        {rows.map((c) => (
          <tr key={c.id} className={cn("hover:bg-ivory", c.status === "new" && "bg-gold-50")}>
            <Td><Link href={`/admin/custom-cakes/${c.id}`} className="font-semibold text-burgundy-700 hover:underline">{c.request_number}</Link><DemoTag show={c.is_demo} label={t("demo")} /></Td>
            <Td>{c.customer_name}<span className="block text-xs text-muted">{formatPhone(c.customer_phone)}</span></Td>
            <Td>{[c.cake_type, c.event_type].filter(Boolean).join(" · ") || "—"}<span className="block text-xs text-muted">📷 {c.custom_cake_images?.[0]?.count ?? 0} · {c.fulfillment === "delivery" ? t("delivery") : t("pickup")}</span></Td>
            <Td className="text-sm">{fmtDateTime(c.required_at, locale)}</Td>
            <Td className="tabular-nums">{c.quoted_price ? formatMoney(c.quoted_price, locale) : "—"}</Td>
            <Td><StatusBadge status={c.status} label={tc(c.status)} /></Td>
            <Td className="text-xs text-muted">{fmtDateTime(c.created_at, locale)}</Td>
          </tr>
        ))}
      </Table>
      <Pager page={page} hasNext={(data?.length ?? 0) > PAGE_SIZE} base={`/admin/custom-cakes${qs(f)}`} prevLabel={t("prev")} nextLabel={t("next")} />
    </div>
  );
}
