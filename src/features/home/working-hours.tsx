import { getLocale, getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/routing";
import type { WorkingHours } from "@/server/business";

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export async function WorkingHoursList({ hours, className }: { hours: WorkingHours; className?: string }) {
  const t = await getTranslations("footer");
  const locale = (await getLocale()) as Locale;
  const fmt = new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { weekday: "short" });
  const has = DAYS.some((d) => hours?.[d]);
  if (!has) return <p className={className ?? "text-sm text-muted"}>{t("hoursNotSet")}</p>;
  return (
    <ul className={className ?? "space-y-0.5 text-sm"}>
      {DAYS.map((d, i) => {
        const h = hours[d];
        if (!h) return null;
        return (
          <li key={d} className="flex justify-between gap-6">
            <span className="capitalize">{fmt.format(new Date(Date.UTC(2024, 0, 1 + i)))}</span>
            <span className="font-semibold">{h.closed ? t("closed") : `${h.open}–${h.close}`}</span>
          </li>
        );
      })}
    </ul>
  );
}
