import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Container } from "@/components/ui/primitives";
import { CheckoutWizard, type CheckoutConfig } from "@/features/checkout/checkout-wizard";
import type { Locale } from "@/i18n/routing";
import { getSessionUser } from "@/lib/auth/guards";
import { pageMetadata } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/utils";
import { getBusiness } from "@/server/business";
import { getDeliveryZones } from "@/server/catalog";

export async function generateMetadata({ params }: PageProps<"/[locale]/checkout">): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: "checkout" });
  return pageMetadata({ path: "/checkout", locale, title: t("title"), noindex: true });
}

/** Guest checkout is allowed; signed-in customers get their details pre-filled. */
export default async function CheckoutPage({ params }: PageProps<"/[locale]/checkout">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("checkout");
  const [business, user, zones] = await Promise.all([getBusiness(), getSessionUser(), getDeliveryZones()]);
  if (!business) return null;
  const s = business.settings;
  let prefill = { name: "", phone: "", email: "" };
  let addresses: CheckoutConfig["addresses"] = [];
  if (user) {
    const supabase = await createClient();
    const [{ data: profile }, { data: addr }] = await Promise.all([
      supabase.from("profiles").select("full_name, phone, email").eq("id", user.id).maybeSingle(),
      supabase.from("addresses").select("id, label, address_line, district, directions, latitude, longitude, is_default").eq("user_id", user.id).order("is_default", { ascending: false }),
    ]);
    prefill = {
      name: profile?.full_name ?? "",
      phone: profile?.phone ? formatPhone(profile.phone) : "",
      email: profile?.email && !profile.email.endsWith(".local") ? profile.email : "",
    };
    addresses = (addr ?? []) as CheckoutConfig["addresses"];
  }
  const config: CheckoutConfig = {
    orderingEnabled: s.ordering_enabled,
    deliveryEnabled: s.delivery_enabled,
    pickupEnabled: s.pickup_enabled,
    payments: { cash: s.payment_cash_enabled, card_on_delivery: s.payment_card_on_delivery_enabled, online: s.payment_online_enabled },
    zones,
    hours: (s.delivery_hours && Object.keys(s.delivery_hours).length ? s.delivery_hours : s.working_hours) ?? {},
    minOrder: s.min_order_amount,
    prefill,
    addresses,
  };
  return (
    <Container className="py-12 sm:py-16">
      <h1 className="mb-10 text-center font-display text-5xl font-semibold">{t("title")}</h1>
      <CheckoutWizard config={config} />
    </Container>
  );
}
