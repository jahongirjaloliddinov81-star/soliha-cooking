import { Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Container } from "@/components/ui/primitives";
import { CustomCakeForm } from "@/features/cafe/custom-cake-form";
import type { Locale } from "@/i18n/routing";
import { getSessionUser } from "@/lib/auth/guards";
import { imageUrl } from "@/lib/images";
import { tr } from "@/lib/i18n/text";
import { pageMetadata } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/utils";
import { getBusiness } from "@/server/business";
import { getContent, getDeliveryZones, getGallery } from "@/server/catalog";

export async function generateMetadata({ params }: PageProps<"/[locale]/custom-cake">): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const content = await getContent();
  const t = await getTranslations({ locale, namespace: "customCake" });
  return pageMetadata({
    path: "/custom-cake",
    locale,
    title: content["custom_cake.page.title"] ? tr(content["custom_cake.page.title"], locale) : t("title"),
    description: content["custom_cake.page.subtitle"] ? tr(content["custom_cake.page.subtitle"], locale) : t("subtitle"),
  });
}

export default async function CustomCakePage({ params }: PageProps<"/[locale]/custom-cake">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("customCake");
  const [business, content, zones, gallery, user] = await Promise.all([getBusiness(), getContent(), getDeliveryZones(), getGallery({ homeOnly: true }), getSessionUser()]);
  if (!business) return null;
  let prefill = { name: "", phone: "" };
  if (user) {
    const { data } = await (await createClient()).from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle();
    prefill = { name: data?.full_name ?? "", phone: data?.phone ? formatPhone(data.phone) : "" };
  }
  const img = imageUrl(gallery.images[0]?.storage_path, "gallery");
  const title = content["custom_cake.page.title"] ? tr(content["custom_cake.page.title"], locale) : t("title");
  const subtitle = content["custom_cake.page.subtitle"] ? tr(content["custom_cake.page.subtitle"], locale) : t("subtitle");
  const notice = content["custom_cake.notice"] ? tr(content["custom_cake.notice"], locale) : t("notice");

  if (!business.settings.custom_cakes_enabled) {
    return <Container className="py-24 text-center"><h1 className="font-display text-5xl font-semibold">{title}</h1><p className="mt-4 text-muted">{t("disabled")}</p></Container>;
  }

  return (
    <>
      <section className="relative isolate overflow-hidden bg-chocolate-900 text-white">
        {img && <Image src={img} alt="" fill priority sizes="100vw" className="-z-10 object-cover opacity-35" />}
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-chocolate-950 via-chocolate-900/85 to-chocolate-900/30" />
        <Container className="py-20 sm:py-28">
          <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.3em] text-gold-300"><Sparkles className="size-4" aria-hidden />{t("eyebrow")}</p>
          <h1 className="mt-5 max-w-3xl font-display text-5xl font-semibold leading-tight sm:text-7xl">{title}</h1>
          <p className="mt-5 max-w-xl text-lg text-chocolate-100">{subtitle}</p>
        </Container>
      </section>
      <Container className="max-w-4xl py-12 sm:py-16">
        <CustomCakeForm
          notice={notice}
          minLeadHours={business.settings.custom_cake_min_lead_hours}
          deliveryEnabled={business.settings.delivery_enabled}
          zones={zones.map((z) => ({ id: z.id, name: z.name }))}
          prefill={prefill}
        />
      </Container>
    </>
  );
}
