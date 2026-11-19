import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { DemoTag, PageHeader } from "@/features/admin/bits";
import { ImageField } from "@/features/admin/image-field";
import { ActionButton, ActionForm, AdminCard, I18nField, Toggle } from "@/features/admin/ui";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { deleteDiscount, deletePromotion, saveDiscount, savePromotion } from "@/server/actions/admin/operations";
import { fmtDateTime, staffPage, toLocalInput } from "@/server/admin/page";

type Code = { id: string; code: string; type: "percent" | "fixed"; value: number; description: I18nText | null; max_discount_amount: number | null; min_order_amount: number; max_uses: number | null; max_uses_per_customer: number | null; used_count: number; starts_at: string | null; ends_at: string | null; is_active: boolean; is_demo: boolean };
type Promo = { id: string; title: I18nText; subtitle: I18nText | null; image_path: string | null; link_url: string | null; sort_order: number; starts_at: string | null; ends_at: string | null; is_active: boolean; is_demo: boolean };

function CodeFields({ c, t }: { c?: Code; t: (k: string) => string }) {
  const k = c?.id ?? "new";
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-4">
        <div><Label htmlFor={`code-${k}`}>{t("code")} *</Label><Input id={`code-${k}`} name="code" required pattern="[A-Za-z0-9_\-]{3,32}" defaultValue={c?.code} className="uppercase" /></div>
        <div>
          <Label htmlFor={`type-${k}`}>{t("discountType")}</Label>
          <select id={`type-${k}`} name="type" defaultValue={c?.type ?? "percent"} className="h-11 w-full rounded-xl border border-border bg-white px-3 text-sm">
            <option value="percent">%</option><option value="fixed">UZS</option>
          </select>
        </div>
        <div><Label htmlFor={`val-${k}`}>{t("value")} *</Label><Input id={`val-${k}`} name="value" inputMode="numeric" required defaultValue={c?.value ?? ""} /></div>
        <div><Label htmlFor={`max-${k}`}>{t("maxDiscount")}</Label><Input id={`max-${k}`} name="max_discount_amount" inputMode="numeric" defaultValue={c?.max_discount_amount ?? ""} /></div>
        <div><Label htmlFor={`min-${k}`}>{t("minOrder")}</Label><Input id={`min-${k}`} name="min_order_amount" inputMode="numeric" defaultValue={c?.min_order_amount ?? 0} /></div>
        <div><Label htmlFor={`mu-${k}`}>{t("maxUses")}</Label><Input id={`mu-${k}`} name="max_uses" type="number" defaultValue={c?.max_uses ?? ""} /></div>
        <div><Label htmlFor={`mc-${k}`}>{t("maxPerCustomer")}</Label><Input id={`mc-${k}`} name="max_uses_per_customer" type="number" defaultValue={c?.max_uses_per_customer ?? ""} /></div>
        <div />
        <div className="sm:col-span-2"><Label htmlFor={`sa-${k}`}>{t("startsAt")}</Label><Input id={`sa-${k}`} type="datetime-local" name="starts_at" defaultValue={toLocalInput(c?.starts_at)} /></div>
        <div className="sm:col-span-2"><Label htmlFor={`ea-${k}`}>{t("endsAt")}</Label><Input id={`ea-${k}`} type="datetime-local" name="ends_at" defaultValue={toLocalInput(c?.ends_at)} /></div>
      </div>
      <I18nField name="description" label={t("description")} value={c?.description} maxLength={200} />
      <Toggle name="is_active" label={t("active")} defaultChecked={c?.is_active ?? true} />
    </div>
  );
}

function PromoFields({ p, t }: { p?: Promo; t: (k: string) => string }) {
  const k = p?.id ?? "new";
  return (
    <div className="space-y-3">
      <I18nField name="title" label={t("title")} value={p?.title} required maxLength={120} />
      <I18nField name="subtitle" label={t("subtitle")} value={p?.subtitle} maxLength={200} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor={`link-${k}`}>{t("linkUrl")}</Label><Input id={`link-${k}`} name="link_url" placeholder="/menu" defaultValue={p?.link_url ?? ""} /><p className="mt-1 text-xs text-muted">{t("linkUrlHint")}</p></div>
        <div><Label htmlFor={`so-${k}`}>{t("sortOrder")}</Label><Input id={`so-${k}`} name="sort_order" type="number" defaultValue={p?.sort_order ?? 0} /></div>
        <div><Label htmlFor={`psa-${k}`}>{t("startsAt")}</Label><Input id={`psa-${k}`} type="datetime-local" name="starts_at" defaultValue={toLocalInput(p?.starts_at)} /></div>
        <div><Label htmlFor={`pea-${k}`}>{t("endsAt")}</Label><Input id={`pea-${k}`} type="datetime-local" name="ends_at" defaultValue={toLocalInput(p?.ends_at)} /></div>
      </div>
      <ImageField name="image_path" bucket="brand" value={p?.image_path} label={t("image")} />
      <Toggle name="is_active" label={t("active")} defaultChecked={p?.is_active ?? true} />
    </div>
  );
}

export default async function AdminDiscountsPage({ params }: PageProps<"/[locale]/admin/discounts">) {
  const { locale, db, business, t } = await staffPage(params, "promotions.manage", "/admin/discounts");
  const [codes, promos] = await Promise.all([
    db.from("discount_codes").select("*").eq("business_id", business.id).order("created_at", { ascending: false }),
    db.from("promotions").select("*").eq("business_id", business.id).order("sort_order"),
  ]);
  const tt = t as unknown as (k: string) => string;
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("discounts")} subtitle={t("discountsHint")} />
      <AdminCard title={t("discountCodes")}>
        <ul className="mb-6 space-y-3">
          {(codes.data as Code[] | null)?.map((c) => (
            <li key={c.id} className="rounded-xl border border-border">
              <details>
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 p-3">
                  <span><b className="font-mono">{c.code}</b> · {c.type === "percent" ? `${c.value}%` : formatMoney(c.value, locale)}<DemoTag show={c.is_demo} label={t("demo")} />{!c.is_active && <span className="ml-2 text-xs text-muted">({t("inactive")})</span>}</span>
                  <span className="text-xs text-muted">{t("usedN", { n: c.used_count })}{c.ends_at && ` · ${t("until")} ${fmtDateTime(c.ends_at, locale)}`}</span>
                </summary>
                <div className="border-t border-border p-3">
                  <ActionForm action={saveDiscount.bind(null, c.id)} success={t("saved")} className="space-y-3"><CodeFields c={c} t={tt} /><Button type="submit" size="sm">{t("save")}</Button></ActionForm>
                  <ActionButton size="sm" variant="ghost" className="mt-2 text-burgundy-700" action={deleteDiscount.bind(null, c.id)} confirm={t("confirmDelete")} success={t("deleted")}>{t("delete")}</ActionButton>
                </div>
              </details>
            </li>
          ))}
        </ul>
        <h3 className="mb-3 font-semibold">{t("addCode")}</h3>
        <ActionForm action={saveDiscount.bind(null, null)} success={t("saved")} resetOnSuccess className="space-y-3"><CodeFields t={tt} /><Button type="submit">{t("addCode")}</Button></ActionForm>
      </AdminCard>

      <AdminCard title={t("promotions")}>
        <p className="mb-4 text-sm text-muted">{t("promotionsHint")}</p>
        <ul className="mb-6 space-y-3">
          {(promos.data as Promo[] | null)?.map((p) => (
            <li key={p.id} className="rounded-xl border border-border">
              <details>
                <summary className="cursor-pointer list-none p-3"><b>{tr(p.title, locale)}</b><DemoTag show={p.is_demo} label={t("demo")} />{!p.is_active && <span className="ml-2 text-xs text-muted">({t("inactive")})</span>}</summary>
                <div className="border-t border-border p-3">
                  <ActionForm action={savePromotion.bind(null, p.id)} success={t("saved")} className="space-y-3"><PromoFields p={p} t={tt} /><Button type="submit" size="sm">{t("save")}</Button></ActionForm>
                  <ActionButton size="sm" variant="ghost" className="mt-2 text-burgundy-700" action={deletePromotion.bind(null, p.id)} confirm={t("confirmDelete")} success={t("deleted")}>{t("delete")}</ActionButton>
                </div>
              </details>
            </li>
          ))}
        </ul>
        <h3 className="mb-3 font-semibold">{t("addPromotion")}</h3>
        <ActionForm action={savePromotion.bind(null, null)} success={t("saved")} resetOnSuccess className="space-y-3"><PromoFields t={tt} /><Button type="submit">{t("addPromotion")}</Button></ActionForm>
      </AdminCard>
    </div>
  );
}
