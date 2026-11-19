import { Briefcase, Clock, ListChecks } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageShell } from "@/components/layout/page-shell";
import { JobForm } from "@/features/requests/job-form";
import type { Locale } from "@/i18n/routing";
import { tr } from "@/lib/i18n/text";
import { pageMetadata } from "@/lib/seo";
import { getVacancies } from "@/server/content";

export async function generateMetadata({ params }: PageProps<"/[locale]/careers">): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: "careers" });
  return pageMetadata({ path: "/careers", locale, title: t("title"), description: t("lead") });
}

export default async function CareersPage({ params, searchParams }: PageProps<"/[locale]/careers">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("careers");
  const vacancies = await getVacancies();
  const v = (await searchParams).v;
  const selected = typeof v === "string" && vacancies.some((x) => x.id === v) ? v : undefined;

  return (
    <PageShell crumbs={[{ label: t("title") }]} a={t("titleA")} b={t("titleB")} lead={t("lead")}>
      <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <h2 className="font-display text-2xl font-black">{t("openings")}</h2>
          {vacancies.length ? (
            <ul className="mt-6 space-y-3">
              {vacancies.map((x) => (
                <li key={x.id} className="rounded-[1.5rem] border border-border p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="flex items-center gap-3 font-display text-xl font-black">
                      <span className="inline-flex size-10 items-center justify-center rounded-xl bg-gold-500"><Briefcase className="size-5" aria-hidden /></span>
                      {tr(x.title, locale)}
                    </h3>
                    <a href={`?v=${x.id}#apply`} className="pill-gold h-10 px-5 text-sm">{t("apply")}</a>
                  </div>
                  {x.description && <p className="mt-4 whitespace-pre-line text-chocolate-600">{tr(x.description, locale)}</p>}
                  {x.requirements && (
                    <p className="mt-3 flex gap-2 whitespace-pre-line text-sm text-chocolate-600"><ListChecks className="mt-0.5 size-4 shrink-0 text-gold-700" aria-hidden />{tr(x.requirements, locale)}</p>
                  )}
                  {x.schedule && <p className="mt-2 flex gap-2 text-sm font-semibold"><Clock className="mt-0.5 size-4 shrink-0 text-gold-700" aria-hidden />{tr(x.schedule, locale)}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-6 rounded-[1.5rem] bg-beige p-8">
              <p className="font-display text-xl font-bold">{t("noOpenings")}</p>
              <p className="mt-2 text-chocolate-600">{t("noOpeningsHint")}</p>
            </div>
          )}
        </div>
        <div>
          <h2 className="mb-6 font-display text-2xl font-black">{t("formTitle")}</h2>
          <JobForm key={selected ?? "open"} selected={selected} vacancies={vacancies.map((x) => ({ id: x.id, title: tr(x.title, locale) }))} />
        </div>
      </div>
    </PageShell>
  );
}
