import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageShell } from "@/components/layout/page-shell";
import { NewsCard } from "@/features/home/v2";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { pageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { getNews, type NewsKind } from "@/server/content";

export async function generateMetadata({ params }: PageProps<"/[locale]/news">): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: "news" });
  return pageMetadata({ path: "/news", locale, title: t("title"), description: t("lead") });
}

const TABS = ["all", "deal", "news", "blog"] as const;

export default async function NewsPage({ params, searchParams }: PageProps<"/[locale]/news">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("news");
  const raw = (await searchParams).tab;
  const tab = TABS.includes(raw as (typeof TABS)[number]) ? (raw as (typeof TABS)[number]) : "all";
  const posts = await getNews(tab === "all" ? undefined : (tab as NewsKind), 60);

  return (
    <PageShell crumbs={[{ label: t("title") }]} a={t("titleA")} b={t("titleB")} lead={t("lead")}>
      <div role="tablist" aria-label={t("title")} className="no-scrollbar -mx-1 mb-8 flex gap-2 overflow-x-auto px-1">
        {TABS.map((k) => (
          <Link
            key={k}
            role="tab"
            aria-selected={tab === k}
            href={k === "all" ? "/news" : `/news?tab=${k}`}
            className={cn("shrink-0 rounded-full px-5 py-2.5 text-sm font-bold transition-colors", tab === k ? "bg-gold-500" : "bg-beige hover:bg-gold-200")}
          >
            {t(`tab_${k}`)}
          </Link>
        ))}
      </div>
      {posts.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((p) => <NewsCard key={p.id} post={p} locale={locale} kindLabel={t(`kind_${p.kind}`)} />)}
        </div>
      ) : (
        <div className="rounded-[1.75rem] bg-blush-50 px-6 py-16 text-center">
          <p className="font-display text-2xl font-bold">{t("empty")}</p>
          <p className="mt-2 text-chocolate-500">{t("emptyHint")}</p>
        </div>
      )}
    </PageShell>
  );
}
