import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/ui/status-badge";
import { DemoTag, PageHeader } from "@/features/admin/bits";
import { ActionButton, ActionForm, AdminCard } from "@/features/admin/ui";
import { Link } from "@/i18n/navigation";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatPhone } from "@/lib/utils";
import { addInternalNote } from "@/server/actions/admin/orders";
import { convertCakeToOrder, markCakeAccepted, sendCakeQuote, setCakeStatus, updateCakeDetails } from "@/server/actions/admin/operations";
import { fmtDateTime, staffPage, toLocalInput } from "@/server/admin/page";

const SPEC = ["cake_type", "shape", "size", "flavor", "filling", "cream_type", "decoration_style", "main_colors", "inscription", "event_type"] as const;

export default async function AdminCakePage({ params }: PageProps<"/[locale]/admin/custom-cakes/[id]">) {
  const { locale, db, business, t } = await staffPage(params, "customCakes.manage", "/admin/custom-cakes");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const tc = await getTranslations("customCakeStatus");
  const ts = await getTranslations("customCake.spec");
  const { data: c } = await db.from("custom_cake_requests").select("*").eq("id", id).eq("business_id", business.id).maybeSingle();
  if (!c) notFound();
  const [images, history, notes, zone] = await Promise.all([
    db.from("custom_cake_images").select("id, storage_path").eq("request_id", id).order("created_at"),
    db.from("custom_cake_status_history").select("*").eq("request_id", id).order("created_at"),
    db.from("internal_notes").select("id, body, created_at").eq("entity_type", "custom_cake_request").eq("entity_id", id).order("created_at", { ascending: false }),
    c.delivery_zone_id ? db.from("delivery_zones").select("name").eq("id", c.delivery_zone_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  // Reference photos live in a PRIVATE bucket: short-lived signed URLs, issued only after the capability check above.
  const paths = (images.data ?? []).filter((i) => !/^https?:/.test(i.storage_path)).map((i) => i.storage_path);
  const signed = paths.length ? (await createAdminClient().storage.from("custom-cake-references").createSignedUrls(paths, 600)).data ?? [] : [];
  const urlOf = (p: string) => (/^https?:/.test(p) ? p : signed.find((s) => s.path === p)?.signedUrl ?? null);
  const closed = ["rejected", "cancelled", "delivered"].includes(c.status) || !!c.order_id;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${t("cakeRequest")} ${c.request_number}`}
        subtitle={<>{fmtDateTime(c.created_at, locale)}<DemoTag show={c.is_demo} label={t("demo")} /></>}
        actions={<Link href="/admin/custom-cakes" className="inline-flex h-11 items-center rounded-pill px-4 text-sm">← {t("customCakes")}</Link>}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <AdminCard title={<span className="flex items-center gap-3">{t("status")} <StatusBadge status={c.status} label={tc(c.status)} /></span>}>
            {c.order_id ? (
              <p className="text-sm">{t("convertedToOrder")} <Link href={`/admin/orders/${c.order_id}`} className="font-semibold text-burgundy-700 hover:underline">{t("openOrder")} →</Link></p>
            ) : closed ? (
              <p className="text-sm text-muted">{t("requestClosed")}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {c.status === "new" && <ActionButton action={setCakeStatus.bind(null, c.id, "under_review")} success={t("saved")}>{tc("under_review")}</ActionButton>}
                {c.status !== "waiting_customer" && <ActionButton variant="outline" action={setCakeStatus.bind(null, c.id, "waiting_customer")} success={t("saved")}>{tc("waiting_customer")}</ActionButton>}
                {c.status === "quoted" && <ActionButton variant="outline" action={markCakeAccepted.bind(null, c.id)} confirm={t("confirmAcceptedByPhone")} success={t("saved")}>{t("acceptedByPhone")}</ActionButton>}
                {c.status === "accepted" && <ActionButton action={convertCakeToOrder.bind(null, c.id)} confirm={t("confirmConvert")} success={t("converted")}>{t("convertToOrder")}</ActionButton>}
                <ActionButton variant="ghost" className="text-burgundy-700" action={setCakeStatus.bind(null, c.id, "rejected")} confirm={t("confirmReject")} success={t("saved")}>{t("reject")}</ActionButton>
              </div>
            )}
          </AdminCard>

          {!closed && (
            <AdminCard title={t("sendQuote")}>
              <ActionForm action={sendCakeQuote.bind(null, c.id)} success={t("quoteSent")} className="grid gap-3 sm:grid-cols-2">
                <div><Label htmlFor="quoted_price">{t("price")} (UZS) *</Label><Input id="quoted_price" name="quoted_price" inputMode="numeric" required defaultValue={c.quoted_price ?? ""} /></div>
                <div><Label htmlFor="quoted_prep_minutes">{t("prepMinutes")}</Label><Input id="quoted_prep_minutes" name="quoted_prep_minutes" type="number" min={0} defaultValue={c.quoted_prep_minutes ?? ""} /></div>
                <div className="sm:col-span-2"><Label htmlFor="quote_note">{t("quoteNote")}</Label><Textarea id="quote_note" name="quote_note" maxLength={1000} defaultValue={c.quote_note ?? ""} /></div>
                <div><Button type="submit">{c.quoted_price ? t("updateQuote") : t("sendQuote")}</Button></div>
                <p className="text-xs text-muted sm:col-span-2">{t("quoteHint")}</p>
              </ActionForm>
            </AdminCard>
          )}

          <AdminCard title={t("referencePhotos")}>
            {images.data?.length ? (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {images.data.map((i) => {
                  const u = urlOf(i.storage_path);
                  return (
                    <li key={i.id}>
                      {u ? <a href={u} target="_blank" rel="noreferrer"><img src={u} alt="" className="aspect-square w-full rounded-xl border border-border object-cover" /></a> : <div className="aspect-square rounded-xl bg-ivory" />}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-muted">{t("noPhotos")}</p>}
          </AdminCard>

          <AdminCard title={t("cakeDetails")}>
            <ActionForm action={updateCakeDetails.bind(null, c.id)} success={t("saved")} className="grid gap-3 sm:grid-cols-2">
              {SPEC.map((k) => (
                <div key={k}><Label htmlFor={k}>{ts(k)}</Label><Input id={k} name={k} defaultValue={c[k] ?? ""} maxLength={200} /></div>
              ))}
              <div><Label htmlFor="weight_kg">{t("weightKg")}</Label><Input id="weight_kg" name="weight_kg" inputMode="decimal" defaultValue={c.weight_grams ? c.weight_grams / 1000 : ""} /></div>
              <div><Label htmlFor="portions">{t("portions")}</Label><Input id="portions" name="portions" type="number" defaultValue={c.portions ?? ""} /></div>
              <div><Label htmlFor="required_at">{t("requiredAt")}</Label><Input id="required_at" name="required_at" type="datetime-local" defaultValue={toLocalInput(c.required_at)} /></div>
              <div className="sm:col-span-2"><Label htmlFor="instructions">{t("instructions")}</Label><Textarea id="instructions" name="instructions" defaultValue={c.instructions ?? ""} maxLength={3000} /></div>
              <div><Button type="submit">{t("save")}</Button></div>
            </ActionForm>
          </AdminCard>

          <AdminCard title={t("history")}>
            <ol className="space-y-1 text-sm">
              {history.data?.map((h) => (
                <li key={h.id}><span className="text-muted">{fmtDateTime(h.created_at, locale)}</span> · {h.from_status ? `${tc(h.from_status)} → ` : ""}<b>{tc(h.to_status)}</b>{h.note && <span className="text-muted"> — {h.note}</span>}</li>
              ))}
            </ol>
          </AdminCard>
        </div>

        <div className="space-y-6">
          <AdminCard title={t("customer")}>
            <p className="font-semibold">{c.customer_name}</p>
            <a href={`tel:${c.customer_phone}`} className="text-burgundy-700 hover:underline">{formatPhone(c.customer_phone)}</a>
            <dl className="mt-4 space-y-1 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted">{t("requiredAt")}</dt><dd>{fmtDateTime(c.required_at, locale)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">{t("fulfillment")}</dt><dd>{c.fulfillment === "delivery" ? t("delivery") : t("pickup")}</dd></div>
              {c.fulfillment === "delivery" && <div className="flex justify-between gap-3"><dt className="text-muted">{t("address")}</dt><dd className="text-right">{[c.address_line, zone.data && tr(zone.data.name as I18nText, locale)].filter(Boolean).join(", ")}{c.address_directions && <span className="block text-xs text-muted">{c.address_directions}</span>}</dd></div>}
              {c.quoted_price && <div className="flex justify-between gap-3"><dt className="text-muted">{t("quotedPrice")}</dt><dd className="font-semibold">{formatMoney(c.quoted_price, locale)}</dd></div>}
              <div className="flex justify-between gap-3"><dt className="text-muted">{t("language")}</dt><dd className="uppercase">{c.locale}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">{t("tracking")}</dt><dd><Link href={`/custom-cake/${c.tracking_token}`} target="_blank" className="text-burgundy-600 hover:underline">{t("open")}</Link></dd></div>
            </dl>
          </AdminCard>
          <AdminCard title={t("internalNotes")}>
            <ActionForm action={addInternalNote.bind(null, "custom_cake_request", c.id)} success={t("saved")} resetOnSuccess className="space-y-2">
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
