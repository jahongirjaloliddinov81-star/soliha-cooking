import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/ui/status-badge";
import { PageHeader, Stat, Table, Td } from "@/features/admin/bits";
import { ActionForm, AdminCard } from "@/features/admin/ui";
import { Link } from "@/i18n/navigation";
import { formatMoney } from "@/lib/i18n/text";
import { formatPhone } from "@/lib/utils";
import { addInternalNote, updateCustomer } from "@/server/actions/admin/orders";
import { fmtDateTime, staffPage } from "@/server/admin/page";

export default async function AdminCustomerPage({ params }: PageProps<"/[locale]/admin/customers/[id]">) {
  const { locale, db, business, t } = await staffPage(params, "customers.manage", "/admin/customers");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const to = await getTranslations("orderStatus");
  const { data: c } = await db.from("customers").select("*").eq("id", id).eq("business_id", business.id).maybeSingle();
  if (!c) notFound();
  const [orders, notes] = await Promise.all([
    db.from("orders").select("id, order_number, total, status, created_at").eq("customer_id", id).order("created_at", { ascending: false }).limit(50),
    db.from("internal_notes").select("id, body, created_at").eq("entity_type", "customer").eq("entity_id", id).order("created_at", { ascending: false }),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title={c.full_name || formatPhone(c.phone)} subtitle={formatPhone(c.phone)} actions={<Link href="/admin/customers" className="inline-flex h-11 items-center rounded-pill px-4 text-sm">← {t("customers")}</Link>} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={t("ordersCount")} value={c.orders_count} />
        <Stat label={t("totalSpent")} value={formatMoney(c.total_spent, locale)} />
        <Stat label={t("lastOrder")} value={<span className="text-base">{fmtDateTime(c.last_order_at, locale)}</span>} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <AdminCard title={t("orders")}>
          <Table head={[t("number"), t("total"), t("status"), t("created")]} empty={!orders.data?.length} emptyText={t("noOrders")}>
            {orders.data?.map((o) => (
              <tr key={o.id}>
                <Td><Link href={`/admin/orders/${o.id}`} className="font-semibold text-burgundy-700 hover:underline">{o.order_number}</Link></Td>
                <Td className="tabular-nums">{formatMoney(o.total, locale)}</Td>
                <Td><StatusBadge status={o.status} label={to(o.status)} /></Td>
                <Td className="text-xs text-muted">{fmtDateTime(o.created_at, locale)}</Td>
              </tr>
            ))}
          </Table>
        </AdminCard>
        <div className="space-y-6">
          <AdminCard title={t("customerProfile")}>
            <ActionForm action={updateCustomer.bind(null, c.id)} success={t("saved")} className="space-y-3">
              <div><Label htmlFor="full_name">{t("name")}</Label><Input id="full_name" name="full_name" defaultValue={c.full_name ?? ""} /></div>
              <div><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" defaultValue={c.email ?? ""} /></div>
              <div>
                <Label htmlFor="status">{t("status")}</Label>
                <select id="status" name="status" defaultValue={c.status} className="h-11 w-full rounded-xl border border-border bg-white px-3 text-sm">
                  <option value="active">{t("active")}</option>
                  <option value="blocked">{t("blocked")}</option>
                </select>
                <p className="mt-1 text-xs text-muted">{t("blockedHint")}</p>
              </div>
              <Button type="submit">{t("save")}</Button>
            </ActionForm>
          </AdminCard>
          <AdminCard title={t("internalNotes")}>
            <ActionForm action={addInternalNote.bind(null, "customer", c.id)} success={t("saved")} resetOnSuccess className="space-y-2">
              <Textarea name="body" required maxLength={4000} aria-label={t("internalNotes")} placeholder={t("notePlaceholder")} />
              <Button type="submit" size="sm">{t("addNote")}</Button>
            </ActionForm>
            <ul className="mt-4 space-y-3 text-sm">
              {notes.data?.map((n) => <li key={n.id} className="rounded-xl bg-ivory p-3"><p className="whitespace-pre-wrap">{n.body}</p><p className="mt-1 text-xs text-muted">{fmtDateTime(n.created_at, locale)}</p></li>)}
            </ul>
          </AdminCard>
        </div>
      </div>
    </div>
  );
}
