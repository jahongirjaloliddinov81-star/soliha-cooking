import { DemoTag, FilterBar, FilterField, PageHeader, Pager, Table, Td, fieldCls, qs } from "@/features/admin/bits";
import { Link } from "@/i18n/navigation";
import { formatMoney } from "@/lib/i18n/text";
import { cn, formatPhone } from "@/lib/utils";
import { fmtDateTime, likeSafe, one, pageOf, PAGE_SIZE, staffPage } from "@/server/admin/page";

export default async function AdminCustomersPage({ params, searchParams }: PageProps<"/[locale]/admin/customers">) {
  const { locale, db, business, t } = await staffPage(params, "customers.manage", "/admin/customers");
  const sp = await searchParams;
  const f = { q: one(sp.q), status: one(sp.status), sort: one(sp.sort) };
  const { page, from, to } = pageOf(sp);
  let q = db.from("customers").select("*").eq("business_id", business.id).range(from, to + 1);
  q = f.sort === "spent" ? q.order("total_spent", { ascending: false }) : f.sort === "orders" ? q.order("orders_count", { ascending: false }) : q.order("last_order_at", { ascending: false, nullsFirst: false });
  if (f.status === "blocked" || f.status === "active") q = q.eq("status", f.status);
  const s = likeSafe(f.q);
  if (s) q = q.or(`full_name.ilike.%${s}%,phone.ilike.%${s.replace(/\D/g, "") || s}%,email.ilike.%${s}%`);
  const { data } = await q;
  const rows = data?.slice(0, PAGE_SIZE) ?? [];
  return (
    <div>
      <PageHeader title={t("customers")} subtitle={t("customersHint")} />
      <FilterBar resetHref="/admin/customers" applyLabel={t("apply")} resetLabel={t("reset")}>
        <FilterField label={t("search")}><input name="q" defaultValue={f.q} className={cn(fieldCls, "w-56")} /></FilterField>
        <FilterField label={t("status")}>
          <select name="status" defaultValue={f.status} className={fieldCls}>
            <option value="">{t("all")}</option><option value="active">{t("active")}</option><option value="blocked">{t("blocked")}</option>
          </select>
        </FilterField>
        <FilterField label={t("sortBy")}>
          <select name="sort" defaultValue={f.sort} className={fieldCls}>
            <option value="">{t("lastOrder")}</option><option value="spent">{t("totalSpent")}</option><option value="orders">{t("ordersCount")}</option>
          </select>
        </FilterField>
      </FilterBar>
      <Table head={[t("name"), t("phone"), t("ordersCount"), t("totalSpent"), t("lastOrder"), t("status")]} empty={!rows.length} emptyText={t("noCustomers")}>
        {rows.map((c) => (
          <tr key={c.id} className="hover:bg-ivory">
            <Td><Link href={`/admin/customers/${c.id}`} className="font-semibold text-burgundy-700 hover:underline">{c.full_name || "—"}</Link><DemoTag show={c.is_demo} label={t("demo")} />{!c.user_id && <span className="block text-xs text-muted">{t("guest")}</span>}</Td>
            <Td>{formatPhone(c.phone)}</Td>
            <Td className="tabular-nums">{c.orders_count}</Td>
            <Td className="tabular-nums">{formatMoney(c.total_spent, locale)}</Td>
            <Td className="text-xs text-muted">{fmtDateTime(c.last_order_at, locale)}</Td>
            <Td className={cn("text-xs font-semibold", c.status === "blocked" && "text-burgundy-700")}>{c.status === "blocked" ? t("blocked") : t("active")}</Td>
          </tr>
        ))}
      </Table>
      <Pager page={page} hasNext={(data?.length ?? 0) > PAGE_SIZE} base={`/admin/customers${qs(f)}`} prevLabel={t("prev")} nextLabel={t("next")} />
    </div>
  );
}
