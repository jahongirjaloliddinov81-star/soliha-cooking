import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/ui/status-badge";
import { ReorderButton } from "@/features/orders/reorder-button";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requirePageUser } from "@/lib/auth/guards";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { createClient } from "@/lib/supabase/server";

export default async function MyOrdersPage({ params }: PageProps<"/[locale]/account/orders">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const user = await requirePageUser("/account/orders");
  const t = await getTranslations("account");
  const ts = await getTranslations("orderStatus");
  const { data } = await (await createClient())
    .from("orders")
    .select("id, order_number, status, total, tracking_token, created_at, items:order_items(product_name, quantity)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  const fmt = new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { timeZone: "Asia/Tashkent", dateStyle: "medium", timeStyle: "short" });
  if (!data?.length) return <Card className="p-10 text-center text-muted">{t("noOrders")} <Link href="/menu" className="font-semibold text-burgundy-600">{t("toMenu")}</Link></Card>;
  return (
    <ul className="space-y-4">
      {data.map((o) => (
        <li key={o.id}>
          <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <Link href={`/order/${o.tracking_token}`} className="font-display text-xl font-semibold hover:text-burgundy-600">#{o.order_number}</Link>
                <StatusBadge status={o.status} label={ts(o.status as never)} />
              </div>
              <p className="mt-1 text-sm text-muted">{fmt.format(new Date(o.created_at))} · {formatMoney(o.total, locale)}</p>
              <p className="mt-1 truncate text-sm text-chocolate-600">{(o.items as { product_name: I18nText; quantity: number }[]).map((i) => `${tr(i.product_name, locale)} × ${i.quantity}`).join(", ")}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Link href={`/order/${o.tracking_token}`} className="rounded-pill border border-border px-4 py-2 text-sm font-semibold hover:border-gold-500">{t("track")}</Link>
              <ReorderButton token={o.tracking_token} className="h-9 rounded-pill px-4 text-sm" />
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
