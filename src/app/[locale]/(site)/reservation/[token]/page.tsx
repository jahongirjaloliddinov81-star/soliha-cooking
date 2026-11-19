import { CalendarCheck2, CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { z } from "zod";
import { Card, Container } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/ui/status-badge";
import { LiveRefresh } from "@/features/orders/live-refresh";
import type { Locale } from "@/i18n/routing";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function ReservationStatusPage({ params, searchParams }: PageProps<"/[locale]/reservation/[token]">) {
  const { locale, token } = (await params) as { locale: Locale; token: string };
  setRequestLocale(locale);
  if (!z.uuid().safeParse(token).success) notFound();
  const sp = await searchParams;
  const t = await getTranslations("reservation");
  const ts = await getTranslations("reservationStatus");
  const { data } = await (await createClient()).rpc("track_reservation", { p_token: token });
  const r = data as { reservation_number: string; status: string; starts_at: string; ends_at: string; guests: number; table: string | null; special_requests: string | null } | null;
  if (!r) notFound();
  const fmt = new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { timeZone: "Asia/Tashkent", dateStyle: "full", timeStyle: "short" });
  return (
    <Container className="max-w-2xl py-12 sm:py-16">
      <LiveRefresh active={r.status === "pending"} intervalMs={30_000} />
      {sp.new === "1" && (
        <div className="mb-8 rounded-[2rem] bg-white p-8 text-center shadow-lift" role="status">
          <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden />
          <h1 className="mt-4 font-display text-4xl font-semibold">{t("sentTitle")}</h1>
          <p className="mt-2 text-muted">{t("sentText")}</p>
        </div>
      )}
      <Card className="p-8">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 font-display text-3xl font-semibold"><CalendarCheck2 className="size-7 text-gold-600" aria-hidden />#{r.reservation_number}</p>
          <StatusBadge status={r.status} label={ts(r.status as never)} />
        </div>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div><dt className="text-sm text-muted">{t("when")}</dt><dd className="font-semibold">{fmt.format(new Date(r.starts_at))}</dd></div>
          <div><dt className="text-sm text-muted">{t("guests")}</dt><dd className="font-semibold">{r.guests}</dd></div>
          {r.table && <div><dt className="text-sm text-muted">{t("table")}</dt><dd className="font-semibold">{r.table}</dd></div>}
          {r.special_requests && <div className="sm:col-span-2"><dt className="text-sm text-muted">{t("requests")}</dt><dd>{r.special_requests}</dd></div>}
        </dl>
      </Card>
    </Container>
  );
}
