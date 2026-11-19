import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { KitchenBoard, type Ticket } from "@/features/kitchen/kitchen-board";
import type { Locale } from "@/i18n/routing";
import { Link } from "@/i18n/navigation";
import { requirePageCapability } from "@/lib/auth/guards";
import { can } from "@/lib/auth/permissions";
import { tr, type I18nText } from "@/lib/i18n/text";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { getBusiness } from "@/server/business";

const ACTIVE = ["received", "pending_confirmation", "confirmed", "preparing", "ready"];
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function KitchenPage({ params, searchParams }: PageProps<"/[locale]/kitchen">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const user = await requirePageCapability("kitchen.view", "/kitchen");
  const business = await getBusiness();
  if (!business) notFound();
  const t = await getTranslations("k");
  const to = await getTranslations("orderStatus");
  const sp = await searchParams;
  const view = one(sp.view) === "history" ? "history" : "board";
  const q = one(sp.q).replace(/[%_,().*\\]/g, " ").trim().slice(0, 40);
  const type = one(sp.type);
  const db = await createClient();

  let query = db.from("kitchen_tickets").select("*").eq("business_id", business.id);
  if (view === "board") query = query.in("status", ACTIVE).order("due_at", { ascending: true, nullsFirst: false }).order("order_created_at");
  else query = query.in("status", ["handed_to_courier", "on_the_way", "delivered", "picked_up", "cancelled"]).gte("updated_at", hoursAgo(24)).order("updated_at", { ascending: false }).limit(100);
  if (q) query = query.or(`order_number.ilike.%${q}%,customer_name.ilike.%${q}%`);
  if (type === "delivery" || type === "pickup") query = query.eq("fulfillment", type);
  if (type === "cake") query = query.eq("is_custom_cake", true);
  const { data } = await query;
  const tickets = (data ?? []) as Ticket[];
  const link = (o: Record<string, string>) => {
    const s = new URLSearchParams(Object.entries({ view, q, type, ...o }).filter(([, v]) => v)).toString();
    return `/kitchen${s ? `?${s}` : ""}`;
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={link({ view: "" })} className={cn("rounded-full px-4 py-2 text-sm font-semibold", view === "board" ? "bg-white text-chocolate-950" : "bg-white/10")}>{t("board")}</Link>
        <Link href={link({ view: "history" })} className={cn("rounded-full px-4 py-2 text-sm font-semibold", view === "history" ? "bg-white text-chocolate-950" : "bg-white/10")}>{t("history")}</Link>
        <form method="get" className="ml-auto flex flex-wrap gap-2">
          {view === "history" && <input type="hidden" name="view" value="history" />}
          <input name="q" defaultValue={q} placeholder={t("search")} aria-label={t("search")} className="h-10 rounded-xl border border-white/15 bg-white/10 px-3 text-sm text-white placeholder:text-chocolate-300" />
          <select name="type" defaultValue={type} aria-label={t("filter")} className="h-10 rounded-xl border border-white/15 bg-chocolate-900 px-3 text-sm">
            <option value="">{t("all")}</option>
            <option value="delivery">{t("delivery")}</option>
            <option value="pickup">{t("pickup")}</option>
            <option value="cake">{t("customCake")}</option>
          </select>
          <button className="h-10 rounded-xl bg-gold-500 px-4 text-sm font-semibold text-chocolate-950">{t("apply")}</button>
        </form>
      </div>

      {view === "board" ? (
        <KitchenBoard tickets={tickets} businessId={business.id} urgentMinutes={business.settings.kitchen_urgent_minutes} locale={locale} canConfirm={can(user.roles, "orders.manage")} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {tickets.length === 0 && <li className="text-chocolate-300">{t("empty")}</li>}
          {tickets.map((x) => (
            <li key={x.order_id} className="rounded-2xl bg-white/5 p-4">
              <p className="flex justify-between font-semibold"><span>#{x.order_number} · {x.customer_name}</span><span className="text-xs text-chocolate-300">{to(x.status as never)}</span></p>
              <p className="mt-1 text-sm text-chocolate-200">{x.items.map((i) => `${i.quantity}× ${tr(i.name as I18nText, locale)}`).join(", ")}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
