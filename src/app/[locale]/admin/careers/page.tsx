import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { PageHeader, Table, Td } from "@/features/admin/bits";
import { ActionButton, ActionForm, AdminCard, I18nField, Toggle } from "@/features/admin/ui";
import { tr, type I18nText } from "@/lib/i18n/text";
import { cn, formatPhone } from "@/lib/utils";
import { deleteVacancy, saveVacancy, setApplicationStatus } from "@/server/actions/admin/site-content";
import { fmtDateTime, staffPage } from "@/server/admin/page";

type Vacancy = { id: string; title: I18nText; description: I18nText | null; requirements: I18nText | null; schedule: I18nText | null; sort_order: number; is_active: boolean };
type App = { id: string; full_name: string; phone: string; experience: string | null; status: string; created_at: string; vacancy: { title: I18nText } | null };
const STATUSES = ["new", "reviewed", "invited", "rejected"] as const;

function Fields({ v, t }: { v?: Vacancy; t: (k: string) => string }) {
  const k = v?.id ?? "new";
  return (
    <div className="space-y-3">
      <I18nField name="title" label={t("vacancyTitle")} value={v?.title} required maxLength={120} />
      <I18nField name="description" label={t("description")} value={v?.description} multiline maxLength={3000} />
      <I18nField name="requirements" label={t("requirements")} value={v?.requirements} multiline maxLength={2000} />
      <I18nField name="schedule" label={t("schedule")} value={v?.schedule} maxLength={200} />
      <div className="grid gap-3 sm:grid-cols-4"><div><Label htmlFor={`so-${k}`}>{t("sortOrder")}</Label><Input id={`so-${k}`} name="sort_order" type="number" defaultValue={v?.sort_order ?? 0} /></div></div>
      <Toggle name="is_active" label={t("vacancyOpen")} defaultChecked={v?.is_active ?? true} />
    </div>
  );
}

export default async function AdminCareersPage({ params }: PageProps<"/[locale]/admin/careers">) {
  const { locale, db, business, t } = await staffPage(params, "content.manage", "/admin/careers");
  const [vac, apps] = await Promise.all([
    db.from("vacancies").select("*").eq("business_id", business.id).order("sort_order"),
    db.from("job_applications").select("id, full_name, phone, experience, status, created_at, vacancy:vacancies(title)").eq("business_id", business.id).order("created_at", { ascending: false }).limit(200),
  ]);
  const tt = t as unknown as (k: string) => string;
  const list = (apps.data ?? []) as unknown as App[];
  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader title={t("careersAdmin")} subtitle={t("careersAdminHint")} />
      <AdminCard title={`${t("applications")} (${list.length})`}>
        <Table head={[t("date"), t("candidate"), t("position"), t("experience"), t("status")]} empty={!list.length} emptyText={t("nothingYet")}>
          {list.map((a) => (
            <tr key={a.id} className={cn(a.status === "new" && "bg-gold-50")}>
              <Td className="whitespace-nowrap text-xs">{fmtDateTime(a.created_at, locale)}</Td>
              <Td><b>{a.full_name}</b><br /><a href={`tel:${a.phone}`} className="text-sm underline">{formatPhone(a.phone)}</a></Td>
              <Td>{a.vacancy ? tr(a.vacancy.title, locale) : t("openApplication")}</Td>
              <Td className="max-w-xs whitespace-pre-line text-sm">{a.experience ?? "—"}</Td>
              <Td>
                <div className="flex flex-wrap gap-1">
                  {STATUSES.map((s) => (
                    <ActionButton key={s} size="sm" variant={a.status === s ? "primary" : "outline"} disabled={a.status === s} action={setApplicationStatus.bind(null, a.id, s)}>
                      {t(`app_${s}`)}
                    </ActionButton>
                  ))}
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      </AdminCard>
      <AdminCard title={t("vacancies")}>
        <ul className="mb-6 space-y-3">
          {(vac.data as Vacancy[] | null)?.map((v) => (
            <li key={v.id} className="rounded-xl border border-border">
              <details>
                <summary className="cursor-pointer list-none p-3"><b>{tr(v.title, locale)}</b>{!v.is_active && <span className="ml-2 text-xs text-muted">({t("vacancyClosed")})</span>}</summary>
                <div className="border-t border-border p-3">
                  <ActionForm action={saveVacancy.bind(null, v.id)} success={t("saved")} className="space-y-3"><Fields v={v} t={tt} /><Button type="submit" size="sm">{t("save")}</Button></ActionForm>
                  <ActionButton size="sm" variant="ghost" className="mt-2 text-danger" action={deleteVacancy.bind(null, v.id)} confirm={t("confirmDelete")} success={t("deleted")}>{t("delete")}</ActionButton>
                </div>
              </details>
            </li>
          ))}
        </ul>
        <h3 className="mb-3 font-semibold">{t("addVacancy")}</h3>
        <ActionForm action={saveVacancy.bind(null, null)} success={t("saved")} resetOnSuccess className="space-y-3"><Fields t={tt} /><Button type="submit">{t("addVacancy")}</Button></ActionForm>
      </AdminCard>
    </div>
  );
}
