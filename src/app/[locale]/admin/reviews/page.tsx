import { Star } from "lucide-react";
import { DemoTag, PageHeader, Pager, qs } from "@/features/admin/bits";
import { ActionButton, AdminCard } from "@/features/admin/ui";
import { Link } from "@/i18n/navigation";
import { tr, type I18nText } from "@/lib/i18n/text";
import { cn } from "@/lib/utils";
import { moderateReview } from "@/server/actions/admin/catalog";
import { fmtDateTime, one, pageOf, PAGE_SIZE, staffPage } from "@/server/admin/page";

export default async function AdminReviewsPage({ params, searchParams }: PageProps<"/[locale]/admin/reviews">) {
  const { locale, db, business, t } = await staffPage(params, "reviews.moderate", "/admin/reviews");
  const sp = await searchParams;
  const status = ["pending", "approved", "rejected"].includes(one(sp.status)) ? one(sp.status) : "pending";
  const { page, from, to } = pageOf(sp);
  const { data } = await db.from("reviews").select("*, products(name, slug)").eq("business_id", business.id).eq("status", status).order("created_at", { ascending: false }).range(from, to + 1);
  const rows = data?.slice(0, PAGE_SIZE) ?? [];
  return (
    <div className="max-w-4xl">
      <PageHeader title={t("reviews")} subtitle={t("reviewsHint")} />
      <div className="mb-4 flex gap-2">
        {["pending", "approved", "rejected"].map((s) => (
          <Link key={s} href={`/admin/reviews?status=${s}`} className={cn("rounded-pill px-4 py-2 text-sm font-semibold", status === s ? "bg-chocolate-900 text-white" : "bg-white")}>{t(`rv_${s}` as never)}</Link>
        ))}
      </div>
      {!rows.length ? <AdminCard><p className="text-sm text-muted">{t("noReviews")}</p></AdminCard> : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const p = r.products as { name: I18nText; slug: string } | null;
            return (
              <li key={r.id} className="rounded-2xl border border-border bg-white p-4 shadow-soft">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{r.author_name}<DemoTag show={r.is_demo} label={t("demo")} /> <span className="inline-flex align-middle text-gold-500" aria-label={`${r.rating}/5`}>{Array.from({ length: 5 }, (_, i) => <Star key={i} className={cn("size-4", i < r.rating ? "fill-current" : "opacity-30")} />)}</span></p>
                  <span className="text-xs text-muted">{fmtDateTime(r.created_at, locale)}</span>
                </div>
                {p && <p className="text-xs text-muted">{tr(p.name, locale)}</p>}
                {r.body && <p className="mt-2 whitespace-pre-wrap text-sm">{r.body}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {status !== "approved" && <ActionButton size="sm" action={moderateReview.bind(null, r.id, "approved")} success={t("saved")}>{t("approve")}</ActionButton>}
                  {status !== "rejected" && <ActionButton size="sm" variant="outline" action={moderateReview.bind(null, r.id, "rejected")} success={t("saved")}>{t("reject")}</ActionButton>}
                  <ActionButton size="sm" variant="ghost" className="text-burgundy-700" action={moderateReview.bind(null, r.id, "delete")} confirm={t("confirmDelete")} success={t("deleted")}>{t("delete")}</ActionButton>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={page} hasNext={(data?.length ?? 0) > PAGE_SIZE} base={`/admin/reviews${qs({ status })}`} prevLabel={t("prev")} nextLabel={t("next")} />
    </div>
  );
}
