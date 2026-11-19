import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { PageHeader } from "@/features/admin/bits";
import { ActionButton, ActionForm, AdminCard, I18nField, Toggle } from "@/features/admin/ui";
import { tr, type I18nText } from "@/lib/i18n/text";
import { deleteFaq, saveFaq } from "@/server/actions/admin/site-content";
import { staffPage } from "@/server/admin/page";

type Faq = { id: string; question: I18nText; answer: I18nText; sort_order: number; is_active: boolean };

function Fields({ f, t }: { f?: Faq; t: (k: string) => string }) {
  const k = f?.id ?? "new";
  return (
    <div className="space-y-3">
      <I18nField name="question" label={t("question")} value={f?.question} required maxLength={300} />
      <I18nField name="answer" label={t("answer")} value={f?.answer} required multiline maxLength={3000} />
      <div className="grid gap-3 sm:grid-cols-4"><div><Label htmlFor={`so-${k}`}>{t("sortOrder")}</Label><Input id={`so-${k}`} name="sort_order" type="number" defaultValue={f?.sort_order ?? 0} /></div></div>
      <Toggle name="is_active" label={t("active")} defaultChecked={f?.is_active ?? true} />
    </div>
  );
}

export default async function AdminFaqPage({ params }: PageProps<"/[locale]/admin/faq">) {
  const { locale, db, business, t } = await staffPage(params, "content.manage", "/admin/faq");
  const { data } = await db.from("faq_items").select("*").eq("business_id", business.id).order("sort_order");
  const tt = t as unknown as (k: string) => string;
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("faqAdmin")} subtitle={t("faqAdminHint")} />
      <AdminCard title={t("faqAdmin")}>
        <ul className="mb-6 space-y-3">
          {(data as Faq[] | null)?.map((f) => (
            <li key={f.id} className="rounded-xl border border-border">
              <details>
                <summary className="cursor-pointer list-none p-3"><b>{tr(f.question, locale)}</b>{!f.is_active && <span className="ml-2 text-xs text-muted">({t("inactive")})</span>}</summary>
                <div className="border-t border-border p-3">
                  <ActionForm action={saveFaq.bind(null, f.id)} success={t("saved")} className="space-y-3"><Fields f={f} t={tt} /><Button type="submit" size="sm">{t("save")}</Button></ActionForm>
                  <ActionButton size="sm" variant="ghost" className="mt-2 text-danger" action={deleteFaq.bind(null, f.id)} confirm={t("confirmDelete")} success={t("deleted")}>{t("delete")}</ActionButton>
                </div>
              </details>
            </li>
          ))}
        </ul>
        <h3 className="mb-3 font-semibold">{t("addFaq")}</h3>
        <ActionForm action={saveFaq.bind(null, null)} success={t("saved")} resetOnSuccess className="space-y-3"><Fields t={tt} /><Button type="submit">{t("addFaq")}</Button></ActionForm>
      </AdminCard>
    </div>
  );
}
