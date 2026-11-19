import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { PageHeader } from "@/features/admin/bits";
import { ActionButton, ActionForm, AdminCard, I18nField, Toggle } from "@/features/admin/ui";
import { tr, type I18nText } from "@/lib/i18n/text";
import { formatPhone } from "@/lib/utils";
import { deleteBranch, saveBranch } from "@/server/actions/admin/site-content";
import { staffPage } from "@/server/admin/page";

type Branch = { id: string; name: I18nText; address: I18nText; phone: string | null; opens_at: string | null; closes_at: string | null; latitude: number | null; longitude: number | null; map_url: string | null; sort_order: number; is_active: boolean };

function Fields({ b, t }: { b?: Branch; t: (k: string) => string }) {
  const k = b?.id ?? "new";
  return (
    <div className="space-y-3">
      <I18nField name="name" label={t("branchName")} value={b?.name} required maxLength={120} />
      <I18nField name="address" label={t("address")} value={b?.address} required maxLength={300} />
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2"><Label htmlFor={`ph-${k}`}>{t("phone")}</Label><Input id={`ph-${k}`} name="phone" type="tel" placeholder="+998901234567" defaultValue={b?.phone ?? ""} /></div>
        <div><Label htmlFor={`op-${k}`}>{t("opensAt")}</Label><Input id={`op-${k}`} name="opens_at" type="time" defaultValue={b?.opens_at ?? ""} /></div>
        <div><Label htmlFor={`cl-${k}`}>{t("closesAt")}</Label><Input id={`cl-${k}`} name="closes_at" type="time" defaultValue={b?.closes_at ?? ""} /></div>
        <div><Label htmlFor={`la-${k}`}>{t("latitude")}</Label><Input id={`la-${k}`} name="latitude" inputMode="decimal" defaultValue={b?.latitude ?? ""} /></div>
        <div><Label htmlFor={`lo-${k}`}>{t("longitude")}</Label><Input id={`lo-${k}`} name="longitude" inputMode="decimal" defaultValue={b?.longitude ?? ""} /></div>
        <div className="sm:col-span-2"><Label htmlFor={`mu-${k}`}>{t("mapUrl")}</Label><Input id={`mu-${k}`} name="map_url" type="url" placeholder="https://maps.google.com/…" defaultValue={b?.map_url ?? ""} /></div>
        <div><Label htmlFor={`so-${k}`}>{t("sortOrder")}</Label><Input id={`so-${k}`} name="sort_order" type="number" defaultValue={b?.sort_order ?? 0} /></div>
      </div>
      <Toggle name="is_active" label={t("active")} defaultChecked={b?.is_active ?? true} />
    </div>
  );
}

export default async function AdminBranchesPage({ params }: PageProps<"/[locale]/admin/branches">) {
  const { locale, db, business, t } = await staffPage(params, "content.manage", "/admin/branches");
  const { data } = await db.from("branches").select("*").eq("business_id", business.id).order("sort_order");
  const tt = t as unknown as (k: string) => string;
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("branches")} subtitle={t("branchesHint")} />
      <AdminCard title={t("branches")}>
        <ul className="mb-6 space-y-3">
          {(data as Branch[] | null)?.map((b) => (
            <li key={b.id} className="rounded-xl border border-border">
              <details>
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 p-3">
                  <span><b>{tr(b.name, locale)}</b>{!b.is_active && <span className="ml-2 text-xs text-muted">({t("inactive")})</span>}</span>
                  <span className="text-xs text-muted">{tr(b.address, locale)}{b.phone && ` · ${formatPhone(b.phone)}`}</span>
                </summary>
                <div className="border-t border-border p-3">
                  <ActionForm action={saveBranch.bind(null, b.id)} success={t("saved")} className="space-y-3"><Fields b={b} t={tt} /><Button type="submit" size="sm">{t("save")}</Button></ActionForm>
                  <ActionButton size="sm" variant="ghost" className="mt-2 text-danger" action={deleteBranch.bind(null, b.id)} confirm={t("confirmDelete")} success={t("deleted")}>{t("delete")}</ActionButton>
                </div>
              </details>
            </li>
          ))}
        </ul>
        <h3 className="mb-3 font-semibold">{t("addBranch")}</h3>
        <ActionForm action={saveBranch.bind(null, null)} success={t("saved")} resetOnSuccess className="space-y-3"><Fields t={tt} /><Button type="submit">{t("addBranch")}</Button></ActionForm>
      </AdminCard>
    </div>
  );
}
