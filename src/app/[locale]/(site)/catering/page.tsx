import { CalendarCheck, ChefHat, PartyPopper, Truck } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageShell } from "@/components/layout/page-shell";
import { CateringForm } from "@/features/requests/catering-form";
import type { Locale } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo";
import { todayTashkent } from "@/server/admin/page";

export async function generateMetadata({ params }: PageProps<"/[locale]/catering">): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: "catering" });
  return pageMetadata({ path: "/catering", locale, title: t("title"), description: t("lead") });
}

export default async function CateringPage({ params }: PageProps<"/[locale]/catering">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("catering");
  const steps = [
    { icon: PartyPopper, title: t("step1Title"), text: t("step1Text") },
    { icon: CalendarCheck, title: t("step2Title"), text: t("step2Text") },
    { icon: ChefHat, title: t("step3Title"), text: t("step3Text") },
    { icon: Truck, title: t("step4Title"), text: t("step4Text") },
  ];
  return (
    <PageShell crumbs={[{ label: t("title") }]} a={t("titleA")} b={t("titleB")} lead={t("lead")}>
      <div className="grid gap-10 lg:grid-cols-[1fr_1.15fr]">
        <div>
          <h2 className="font-display text-2xl font-black">{t("howTitle")}</h2>
          <ol className="mt-6 space-y-3">
            {steps.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="flex gap-4 rounded-[1.5rem] border border-border p-5">
                <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gold-500"><Icon className="size-6" aria-hidden /></span>
                <div>
                  <p className="font-bold"><span className="text-gold-700">0{i + 1}.</span> {title}</p>
                  <p className="mt-1 text-sm text-chocolate-500">{text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-6 rounded-[1.5rem] bg-beige p-5 text-sm text-chocolate-600">{t("note")}</p>
        </div>
        <div>
          <h2 className="mb-6 font-display text-2xl font-black">{t("formTitle")}</h2>
          <CateringForm minDate={todayTashkent()} />
        </div>
      </div>
    </PageShell>
  );
}
