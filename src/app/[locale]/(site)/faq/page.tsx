import { ChevronDown, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageShell } from "@/components/layout/page-shell";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { tr } from "@/lib/i18n/text";
import { pageMetadata } from "@/lib/seo";
import { getFaq } from "@/server/content";

export async function generateMetadata({ params }: PageProps<"/[locale]/faq">): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: "faq" });
  return pageMetadata({ path: "/faq", locale, title: t("title"), description: t("lead") });
}

export default async function FaqPage({ params }: PageProps<"/[locale]/faq">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("faq");
  const items = await getFaq();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({ "@type": "Question", name: tr(f.question, locale), acceptedAnswer: { "@type": "Answer", text: tr(f.answer, locale) } })),
  };
  return (
    <PageShell crumbs={[{ label: t("title") }]} a={t("titleA")} b={t("titleB")} lead={t("lead")}>
      {items.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />}
      <div className="grid gap-10 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-3">
          {items.map((f, i) => (
            <details key={f.id} className="group rounded-[1.5rem] bg-blush-50 px-6 py-5 open:bg-gold-100" open={i === 0}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-lg font-bold [&::-webkit-details-marker]:hidden">
                {tr(f.question, locale)}
                <ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="mt-3 whitespace-pre-line leading-relaxed text-chocolate-600">{tr(f.answer, locale)}</p>
            </details>
          ))}
          {!items.length && <p className="text-chocolate-500">{t("empty")}</p>}
        </div>
        <aside className="h-fit rounded-[1.75rem] bg-chocolate-900 p-7 text-white">
          <MessageCircle className="size-8 text-gold-500" aria-hidden />
          <p className="mt-4 font-display text-2xl font-black">{t("askTitle")}</p>
          <p className="mt-2 text-sm text-chocolate-200">{t("askText")}</p>
          <Link href="/contact" className="pill-gold mt-6 h-12 w-full text-sm">{t("askCta")}</Link>
        </aside>
      </div>
    </PageShell>
  );
}
