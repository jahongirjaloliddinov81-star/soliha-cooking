import { PageHeader, Table, Td } from "@/features/admin/bits";
import { ActionButton, AdminCard } from "@/features/admin/ui";
import { cn, formatPhone } from "@/lib/utils";
import { setCateringStatus } from "@/server/actions/admin/site-content";
import { fmtDateTime, fmtDay, staffPage } from "@/server/admin/page";

type Req = { id: string; full_name: string; phone: string; event_type: string; event_date: string; guests: number; requirements: string | null; status: string; created_at: string };
const STATUSES = ["new", "contacted", "confirmed", "closed"] as const;

export default async function AdminCateringPage({ params }: PageProps<"/[locale]/admin/catering">) {
  const { locale, db, business, t } = await staffPage(params, "orders.manage", "/admin/catering");
  const { data } = await db.from("catering_requests").select("*").eq("business_id", business.id).order("created_at", { ascending: false }).limit(200);
  const list = (data ?? []) as Req[];
  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader title={t("cateringAdmin")} subtitle={t("cateringAdminHint")} />
      <AdminCard>
        <Table head={[t("received"), t("customer"), t("eventType"), t("eventDate"), t("guests"), t("comment"), t("status")]} empty={!list.length} emptyText={t("nothingYet")}>
          {list.map((r) => (
            <tr key={r.id} className={cn(r.status === "new" && "bg-gold-50")}>
              <Td className="whitespace-nowrap text-xs">{fmtDateTime(r.created_at, locale)}</Td>
              <Td><b>{r.full_name}</b><br /><a href={`tel:${r.phone}`} className="text-sm underline">{formatPhone(r.phone)}</a></Td>
              <Td>{r.event_type}</Td>
              <Td className="whitespace-nowrap">{fmtDay(r.event_date, locale)}</Td>
              <Td>{r.guests}</Td>
              <Td className="max-w-xs whitespace-pre-line text-sm">{r.requirements ?? "—"}</Td>
              <Td>
                <div className="flex flex-wrap gap-1">
                  {STATUSES.map((s) => (
                    <ActionButton key={s} size="sm" variant={r.status === s ? "primary" : "outline"} disabled={r.status === s} action={setCateringStatus.bind(null, r.id, s)}>
                      {t(`cat_${s}`)}
                    </ActionButton>
                  ))}
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      </AdminCard>
    </div>
  );
}
