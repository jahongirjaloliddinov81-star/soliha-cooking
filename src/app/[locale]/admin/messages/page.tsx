import { PageHeader, Pager, qs } from "@/features/admin/bits";
import { ActionButton, AdminCard } from "@/features/admin/ui";
import { Link } from "@/i18n/navigation";
import { cn, formatPhone } from "@/lib/utils";
import { markMessageHandled } from "@/server/actions/admin/orders";
import { fmtDateTime, one, pageOf, PAGE_SIZE, staffPage } from "@/server/admin/page";

export default async function AdminMessagesPage({ params, searchParams }: PageProps<"/[locale]/admin/messages">) {
  const { locale, db, business, t } = await staffPage(params, "messages.view", "/admin/messages");
  const sp = await searchParams;
  const handled = one(sp.view) === "handled";
  const { page, from, to } = pageOf(sp);
  let q = db.from("contact_messages").select("*").eq("business_id", business.id).order("created_at", { ascending: false }).range(from, to + 1);
  q = handled ? q.not("handled_at", "is", null) : q.is("handled_at", null);
  const { data } = await q;
  const rows = data?.slice(0, PAGE_SIZE) ?? [];
  return (
    <div className="max-w-4xl">
      <PageHeader title={t("messages")} subtitle={t("messagesHint")} />
      <div className="mb-4 flex gap-2">
        <Link href="/admin/messages" className={cn("rounded-pill px-4 py-2 text-sm font-semibold", !handled ? "bg-chocolate-900 text-white" : "bg-white")}>{t("unhandled")}</Link>
        <Link href="/admin/messages?view=handled" className={cn("rounded-pill px-4 py-2 text-sm font-semibold", handled ? "bg-chocolate-900 text-white" : "bg-white")}>{t("handled")}</Link>
      </div>
      {!rows.length ? <AdminCard><p className="text-sm text-muted">{t("noMessages")}</p></AdminCard> : (
        <ul className="space-y-3">
          {rows.map((m) => (
            <li key={m.id} className="rounded-2xl border border-border bg-white p-4 shadow-soft">
              <div className="flex flex-wrap justify-between gap-2">
                <p className="font-semibold">{m.name} · <a href={`tel:${m.phone}`} className="text-burgundy-700">{formatPhone(m.phone)}</a></p>
                <span className="text-xs text-muted">{fmtDateTime(m.created_at, locale)} · {String(m.locale).toUpperCase()}</span>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm">{m.message}</p>
              {!handled ? (
                <ActionButton size="sm" className="mt-3" action={markMessageHandled.bind(null, m.id)} success={t("saved")}>{t("markHandled")}</ActionButton>
              ) : <p className="mt-2 text-xs text-muted">{t("handledAt")}: {fmtDateTime(m.handled_at, locale)}</p>}
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} hasNext={(data?.length ?? 0) > PAGE_SIZE} base={`/admin/messages${qs({ view: handled ? "handled" : undefined })}`} prevLabel={t("prev")} nextLabel={t("next")} />
    </div>
  );
}
