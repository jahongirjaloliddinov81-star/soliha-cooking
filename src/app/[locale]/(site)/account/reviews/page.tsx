import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/ui/status-badge";
import { ReviewForm } from "@/features/account/account-forms";
import type { Locale } from "@/i18n/routing";
import { requirePageUser } from "@/lib/auth/guards";
import { tr, type I18nText } from "@/lib/i18n/text";
import { createClient } from "@/lib/supabase/server";

export default async function MyReviewsPage({ params }: PageProps<"/[locale]/account/reviews">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const user = await requirePageUser("/account/reviews");
  const t = await getTranslations("account");
  const supabase = await createClient();
  const [{ data: mine }, { data: bought }] = await Promise.all([
    supabase.from("reviews").select("id, rating, body, status, created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("orders").select("items:order_items(product_id, product_name)").eq("user_id", user.id).in("status", ["delivered", "picked_up"]).limit(50),
  ]);
  const products = new Map<string, string>();
  for (const o of bought ?? []) for (const i of (o.items as { product_id: string | null; product_name: I18nText }[])) if (i.product_id) products.set(i.product_id, tr(i.product_name, locale));
  const statusLabel = { pending: t("reviewPending"), approved: t("reviewApproved"), rejected: t("reviewRejected") } as const;
  return (
    <div className="space-y-6">
      <Card className="p-6">
        <h2 className="mb-5 font-display text-2xl font-semibold">{t("writeReview")}</h2>
        <ReviewForm products={[...products].map(([id, name]) => ({ id, name }))} />
      </Card>
      {mine && mine.length > 0 && (
        <ul className="space-y-3">
          {mine.map((r) => (
            <li key={r.id}>
              <Card className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-gold-700">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
                  <StatusBadge status={r.status} label={statusLabel[r.status as keyof typeof statusLabel]} />
                </div>
                {r.body && <p className="mt-2 text-chocolate-700">{r.body}</p>}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
