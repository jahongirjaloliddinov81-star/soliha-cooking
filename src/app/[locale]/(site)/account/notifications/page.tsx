import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/primitives";
import { MarkAllReadButton } from "@/features/account/account-forms";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requirePageUser } from "@/lib/auth/guards";
import { tr, type I18nText } from "@/lib/i18n/text";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export default async function NotificationsPage({ params }: PageProps<"/[locale]/account/notifications">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const user = await requirePageUser("/account/notifications");
  const t = await getTranslations("notifications");
  const { data } = await (await createClient()).from("notifications").select("id, title, body, link, read_at, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100);
  const fmt = new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { timeZone: "Asia/Tashkent", dateStyle: "medium", timeStyle: "short" });
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-border p-5">
        <h2 className="font-display text-2xl font-semibold">{t("title")}</h2>
        <MarkAllReadButton />
      </div>
      {!data?.length ? <p className="p-10 text-center text-muted">{t("empty")}</p> : (
        <ul>
          {data.map((n) => (
            <li key={n.id} className={cn("border-b border-border/60 last:border-0", !n.read_at && "bg-cream/60")}>
              <Link href={n.link ?? "/account"} className="block p-5 hover:bg-cream">
                <p className="font-semibold">{tr(n.title as I18nText, locale)}</p>
                {n.body && <p className="mt-0.5 text-sm text-chocolate-600">{tr(n.body as I18nText, locale)}</p>}
                <p className="mt-1 text-xs text-muted">{fmt.format(new Date(n.created_at))}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
