import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageShell } from "@/components/layout/page-shell";
import { BranchMap } from "@/features/locations/branch-map";
import type { Locale } from "@/i18n/routing";
import { tr } from "@/lib/i18n/text";
import { pageMetadata } from "@/lib/seo";
import { getBranches } from "@/server/content";

export async function generateMetadata({ params }: PageProps<"/[locale]/locations">): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: "locations" });
  return pageMetadata({ path: "/locations", locale, title: t("title"), description: t("lead") });
}

export default async function LocationsPage({ params }: PageProps<"/[locale]/locations">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("locations");
  const branches = await getBranches();
  const views = branches.map((b) => ({
    id: b.id,
    name: tr(b.name, locale),
    address: tr(b.address, locale),
    phone: b.phone,
    hours: b.opens_at && b.closes_at ? `${b.opens_at} – ${b.closes_at}` : null,
    lat: b.latitude,
    lng: b.longitude,
    mapUrl: b.map_url,
  }));
  return (
    <PageShell crumbs={[{ label: t("title") }]} a={t("titleA")} b={t("titleB")} lead={t("lead")}>
      {views.length ? <BranchMap branches={views} /> : <p className="rounded-[1.75rem] bg-blush-50 p-10 text-center text-chocolate-500">{t("empty")}</p>}
    </PageShell>
  );
}
