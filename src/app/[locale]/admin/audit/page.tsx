import { FilterBar, FilterField, PageHeader, Pager, Table, Td, fieldCls, qs } from "@/features/admin/bits";
import { createAdminClient } from "@/lib/supabase/admin";
import { fmtDateTime, one, pageOf, PAGE_SIZE, staffPage } from "@/server/admin/page";

export default async function AdminAuditPage({ params, searchParams }: PageProps<"/[locale]/admin/audit">) {
  const { locale, db, business, t } = await staffPage(params, "audit.view", "/admin/audit");
  const sp = await searchParams;
  const f = { entity: one(sp.entity) };
  const { page, from, to } = pageOf(sp);
  let q = db.from("audit_logs").select("*").eq("business_id", business.id).order("created_at", { ascending: false }).range(from, to + 1);
  if (/^[a-z_]{2,40}$/.test(f.entity)) q = q.eq("entity_type", f.entity);
  const { data } = await q;
  const rows = data?.slice(0, PAGE_SIZE) ?? [];
  // Resolve actor names (staff display names) with the service role after the capability check.
  const ids = [...new Set(rows.map((r) => r.actor_id).filter(Boolean))] as string[];
  const { data: staff } = ids.length ? await createAdminClient().from("staff_members").select("user_id, display_name").in("user_id", ids) : { data: [] };
  const who = (id: string | null) => (id ? staff?.find((s) => s.user_id === id)?.display_name ?? id.slice(0, 8) : t("system"));
  return (
    <div>
      <PageHeader title={t("audit")} subtitle={t("auditHint")} />
      <FilterBar resetHref="/admin/audit" applyLabel={t("apply")} resetLabel={t("reset")}>
        <FilterField label={t("entity")}>
          <select name="entity" defaultValue={f.entity} className={fieldCls}>
            <option value="">{t("all")}</option>
            {["orders", "products", "categories", "custom_cake_requests", "reservations", "business_settings", "staff_members", "discount_codes", "delivery_zones", "customers"].map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
        </FilterField>
      </FilterBar>
      <Table head={[t("created"), t("actor"), t("action"), t("entity"), t("changes")]} empty={!rows.length} emptyText={t("noData")}>
        {rows.map((r) => (
          <tr key={r.id}>
            <Td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(r.created_at, locale)}</Td>
            <Td className="text-sm">{who(r.actor_id)}</Td>
            <Td className="text-sm font-semibold">{r.action}</Td>
            <Td className="text-xs">{r.entity_type}<span className="block font-mono text-muted">{String(r.entity_id ?? "").slice(0, 8)}</span></Td>
            <Td><details><summary className="cursor-pointer text-xs text-muted">{t("show")}</summary><pre className="mt-1 max-h-60 max-w-xl overflow-auto whitespace-pre-wrap break-all rounded bg-ivory p-2 text-[11px]">{JSON.stringify(r.changes, null, 1)}</pre></details></Td>
          </tr>
        ))}
      </Table>
      <Pager page={page} hasNext={(data?.length ?? 0) > PAGE_SIZE} base={`/admin/audit${qs(f)}`} prevLabel={t("prev")} nextLabel={t("next")} />
    </div>
  );
}
