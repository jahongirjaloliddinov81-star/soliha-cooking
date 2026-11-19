import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/ui/status-badge";
import { ProfileForm } from "@/features/account/account-forms";
import { TelegramCard } from "@/features/account/telegram-card";
import { serverEnv } from "@/config/server-env";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBusiness } from "@/server/business";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requirePageUser } from "@/lib/auth/guards";
import { isPlaceholderEmail } from "@/lib/auth/identity";
import { formatMoney } from "@/lib/i18n/text";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/utils";

function sinceYesterday() {
  return new Date(Date.now() - 864e5).toISOString();
}

export default async function AccountPage({ params }: PageProps<"/[locale]/account">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const user = await requirePageUser("/account");
  const t = await getTranslations("account");
  const ts = await getTranslations("orderStatus");
  const tcs = await getTranslations("customCakeStatus");
  const trs = await getTranslations("reservationStatus");
  const loc = (await getLocale()) as Locale;
  const supabase = await createClient();
  const [{ data: profile }, { data: orders }, { data: cakes }, { data: reservations }] = await Promise.all([
    supabase.from("profiles").select("full_name, username, birth_date, phone, email, preferred_locale").eq("id", user.id).single(),
    supabase.from("orders").select("order_number, status, total, tracking_token, created_at").eq("user_id", user.id).not("status", "in", "(delivered,picked_up,cancelled)").order("created_at", { ascending: false }).limit(5),
    supabase.from("custom_cake_requests").select("request_number, status, tracking_token, required_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(5),
    supabase.from("reservations").select("reservation_number, status, tracking_token, starts_at, guests").eq("user_id", user.id).gte("starts_at", sinceYesterday()).order("starts_at").limit(5),
  ]);
  const business = await getBusiness();
  const { data: tg } = business
    ? await createAdminClient().from("telegram_accounts").select("username, first_name, notify_orders, notify_marketing, blocked_at").eq("business_id", business.id).eq("user_id", user.id).maybeSingle()
    : { data: null };
  const tt = await getTranslations("telegram");
  const fmt = new Intl.DateTimeFormat(loc === "ru" ? "ru-RU" : "uz-Latn-UZ", { timeZone: "Asia/Tashkent", dateStyle: "medium", timeStyle: "short" });
  return (
    <div className="space-y-6">
      <Card className="p-6">
        <h2 className="mb-5 font-display text-2xl font-semibold">{t("profile")}</h2>
        <ProfileForm
          fullName={profile?.full_name ?? ""}
          username={profile?.username ?? ""}
          birthDate={profile?.birth_date ?? ""}
          phone={profile?.phone ? formatPhone(profile.phone) : ""}
          email={profile?.email && !isPlaceholderEmail(profile.email) ? profile.email : null}
          preferredLocale={profile?.preferred_locale ?? "uz"}
        />
      </Card>
      {serverEnv.telegramBotToken && (
        <Card className="p-6">
          <h2 className="mb-4 font-display text-2xl font-semibold">{tt("title")}</h2>
          <TelegramCard
            configured
            staff={user.roles.length > 0}
            linked={tg ? { name: tg.username ? `@${tg.username}` : tg.first_name ?? "Telegram", orders: tg.notify_orders, marketing: tg.notify_marketing, blocked: !!tg.blocked_at } : null}
          />
        </Card>
      )}
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="p-6">
          <h2 className="mb-4 font-display text-2xl font-semibold">{t("activeOrders")}</h2>
          {!orders?.length ? <p className="text-sm text-muted">{t("noActiveOrders")}</p> : (
            <ul className="space-y-3">
              {orders.map((o) => (
                <li key={o.order_number}>
                  <Link href={`/order/${o.tracking_token}`} className="flex items-center justify-between gap-3 rounded-xl p-2 hover:bg-cream">
                    <span><span className="font-semibold">#{o.order_number}</span> <span className="text-sm text-muted">{formatMoney(o.total, loc)}</span></span>
                    <StatusBadge status={o.status} label={ts(o.status as never)} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-6">
          <h2 className="mb-4 font-display text-2xl font-semibold">{t("myCakesAndBookings")}</h2>
          {!cakes?.length && !reservations?.length ? <p className="text-sm text-muted">{t("nothingYet")}</p> : (
            <ul className="space-y-3">
              {cakes?.map((c) => (
                <li key={c.request_number}>
                  <Link href={`/custom-cake/${c.tracking_token}`} className="flex items-center justify-between gap-3 rounded-xl p-2 hover:bg-cream">
                    <span className="font-semibold">🎂 #{c.request_number}</span>
                    <StatusBadge status={c.status} label={tcs(c.status as never)} />
                  </Link>
                </li>
              ))}
              {reservations?.map((r) => (
                <li key={r.reservation_number}>
                  <Link href={`/reservation/${r.tracking_token}`} className="flex items-center justify-between gap-3 rounded-xl p-2 hover:bg-cream">
                    <span><span className="font-semibold">🪑 {fmt.format(new Date(r.starts_at))}</span> <span className="text-sm text-muted">· {r.guests}</span></span>
                    <StatusBadge status={r.status} label={trs(r.status as never)} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
