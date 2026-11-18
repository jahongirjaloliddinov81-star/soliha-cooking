import { getTranslations, setRequestLocale } from "next-intl/server";
import { requirePageCapability } from "@/lib/auth/guards";

export default async function KitchenPage({ params }: PageProps<"/[locale]/kitchen">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requirePageCapability("kitchen.view", "/kitchen");
  const t = await getTranslations("kitchen");
  return <p className="rounded-2xl border border-white/10 bg-white/5 p-6 text-chocolate-100">{t("foundationNotice")}</p>;
}
