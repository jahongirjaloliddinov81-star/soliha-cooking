import { Cake, Gift, ShoppingBag, Sparkles } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/primitives";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requirePageUser } from "@/lib/auth/guards";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { getBusiness } from "@/server/business";

type Entry = { id: string; kind: string; points: number; note: string | null; created_at: string };

/** Customer's bonus points: balance, rules (as configured by the business) and history. */
export default async function LoyaltyPage({ params }: PageProps<"/[locale]/account/loyalty">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const user = await requirePageUser("/account/loyalty");
  const t = await getTranslations("loyalty");
  const business = await getBusiness();
  const db = await createClient();
  const [{ data: s }, { data: bal }, { data: rows }] = await Promise.all([
    db.from("loyalty_settings").select("*").eq("business_id", business!.id).maybeSingle(),
    db.rpc("my_loyalty", { p_business: business!.id }),
    db.from("loyalty_ledger").select("id, kind, points, note, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100),
  ]);
  const balance = (bal as { balance: number } | null)?.balance ?? 0;
  const fmt = new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { timeZone: "Asia/Tashkent", dateStyle: "medium" });

  if (!s?.enabled) {
    return (
      <Card className="p-10 text-center">
        <Gift className="mx-auto size-12 text-gold-500" aria-hidden />
        <h2 className="mt-4 font-display text-2xl font-bold">{t("soonTitle")}</h2>
        <p className="mt-2 text-muted">{t("soonText")}</p>
        {balance > 0 && <p className="mt-4 font-semibold">{t("balanceKept", { points: balance })}</p>}
      </Card>
    );
  }

  const value = balance * s.point_value_uzs;
  const rules = [
    { icon: ShoppingBag, text: t("ruleEarn", { percent: Number(s.earn_percent) }) },
    { icon: Sparkles, text: t("ruleRedeem", { min: s.min_redeem_points, percent: s.max_redeem_percent, value: s.point_value_uzs }) },
    ...(s.birthday_bonus > 0 ? [{ icon: Cake, text: t("ruleBirthday", { points: s.birthday_bonus }) }] : []),
    ...(s.expire_after_days ? [{ icon: Gift, text: t("ruleExpire", { days: s.expire_after_days }) }] : []),
  ];

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-[1.75rem] bg-chocolate-900 p-8 text-white">
        <Gift className="absolute -right-6 -top-6 size-40 text-gold-500/15" aria-hidden />
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-500">{t("title")}</p>
        <p className="mt-3 font-display text-6xl font-black">{balance.toLocaleString("ru-RU")}</p>
        <p className="mt-1 text-chocolate-200">{t("pointsWorth", { amount: formatMoney(value, locale) })}</p>
        <Link href="/menu" className="pill-gold mt-6 h-11 px-6 text-sm">{t("spend")}</Link>
      </div>

      <Card className="p-6">
        <h2 className="font-display text-xl font-bold">{t("rulesTitle")}</h2>
        <ul className="mt-4 space-y-3">
          {rules.map(({ icon: Icon, text }) => (
            <li key={text} className="flex gap-3 text-sm"><Icon className="mt-0.5 size-5 shrink-0 text-gold-600" aria-hidden />{text}</li>
          ))}
        </ul>
        {s.rules_note && <p className="mt-4 whitespace-pre-line rounded-xl bg-beige p-4 text-sm">{tr(s.rules_note as I18nText, locale)}</p>}
      </Card>

      <Card className="overflow-hidden">
        <h2 className="border-b border-border p-5 font-display text-xl font-bold">{t("history")}</h2>
        {!(rows as Entry[] | null)?.length ? <p className="p-10 text-center text-muted">{t("empty")}</p> : (
          <ul>
            {(rows as Entry[]).map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-4 border-b border-border/60 p-4 last:border-0">
                <div>
                  <p className="font-semibold">{t(`kind_${r.kind as "earn" | "redeem" | "refund" | "reverse" | "birthday" | "adjust" | "expire"}`)}{r.note && r.kind !== "birthday" ? ` · ${r.note}` : ""}</p>
                  <p className="text-xs text-muted">{fmt.format(new Date(r.created_at))}</p>
                </div>
                <span className={cn("font-display text-lg font-bold", r.points > 0 ? "text-success" : "text-chocolate-500")}>{r.points > 0 ? "+" : ""}{r.points.toLocaleString("ru-RU")}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
