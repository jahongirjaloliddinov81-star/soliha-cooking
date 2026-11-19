import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Container } from "@/components/ui/primitives";
import { ContactForm } from "@/features/contact/contact-form";
import { LocationSection } from "@/features/home/sections";
import type { Locale } from "@/i18n/routing";
import { getSessionUser } from "@/lib/auth/guards";
import { pageMetadata } from "@/lib/seo";
import { getBusiness } from "@/server/business";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/[locale]/contact">): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: "contact" });
  return pageMetadata({ path: "/contact", locale, title: t("title"), description: t("lead") });
}

export default async function ContactPage({ params }: PageProps<"/[locale]/contact">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("contact");
  const business = await getBusiness();
  const user = await getSessionUser();
  let phone: string | undefined;
  if (user) {
    const { data } = await (await createClient()).from("profiles").select("phone").eq("id", user.id).maybeSingle();
    phone = data?.phone ?? undefined;
  }
  return (
    <>
      <Container className="grid gap-10 py-14 sm:py-20 lg:grid-cols-[1fr_1.2fr]">
        <header>
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold-600">{t("eyebrow")}</p>
          <h1 className="mt-3 font-display text-6xl font-semibold">{t("title")}</h1>
          <p className="mt-4 text-lg text-muted">{t("lead")}</p>
        </header>
        <ContactForm defaultName={user?.fullName ?? undefined} defaultPhone={phone} />
      </Container>
      <LocationSection business={business} />
    </>
  );
}
