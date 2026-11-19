import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Container } from "@/components/ui/primitives";
import { ReservationForm } from "@/features/cafe/reservation-form";
import { WorkingHoursList } from "@/features/home/working-hours";
import type { Locale } from "@/i18n/routing";
import { getSessionUser } from "@/lib/auth/guards";
import { pageMetadata } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/utils";
import { getBusiness } from "@/server/business";

export async function generateMetadata({ params }: PageProps<"/[locale]/reservation">): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: "reservation" });
  return pageMetadata({ path: "/reservation", locale, title: t("title"), description: t("lead") });
}

export default async function ReservationPage({ params }: PageProps<"/[locale]/reservation">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("reservation");
  const [business, user] = await Promise.all([getBusiness(), getSessionUser()]);
  if (!business) return null;
  const s = business.settings;
  let prefill = { name: "", phone: "" };
  if (user) {
    const { data } = await (await createClient()).from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle();
    prefill = { name: data?.full_name ?? "", phone: data?.phone ? formatPhone(data.phone) : "" };
  }
  return (
    <Container className="grid gap-10 py-14 sm:py-20 lg:grid-cols-[1fr_1.6fr]">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold-600">{t("eyebrow")}</p>
        <h1 className="mt-3 font-display text-6xl font-semibold">{t("title")}</h1>
        <p className="mt-4 text-lg text-muted">{t("lead")}</p>
        <div className="mt-8 rounded-[var(--radius-card)] bg-white p-6 shadow-soft">
          <h2 className="mb-3 font-semibold">{t("hours")}</h2>
          <WorkingHoursList hours={s.working_hours} />
        </div>
      </header>
      {s.reservations_enabled ? (
        <ReservationForm hours={s.working_hours} slotMinutes={s.reservation_slot_minutes} durationMinutes={s.reservation_default_duration_minutes} maxGuests={s.reservation_max_guests} tableSelection={s.table_selection_enabled} prefill={prefill} />
      ) : (
        <p className="rounded-[var(--radius-card)] bg-white p-10 text-center text-muted shadow-soft">{t("disabled")}</p>
      )}
    </Container>
  );
}
