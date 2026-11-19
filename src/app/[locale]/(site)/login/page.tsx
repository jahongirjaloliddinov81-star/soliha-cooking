import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, Container } from "@/components/ui/primitives";
import { StaffLoginForm } from "@/features/auth/auth-forms";
import { GoogleLogin, PhoneTelegramLogin } from "@/features/auth/customer-login";
import type { Locale } from "@/i18n/routing";
import { googleLoginEnabled } from "@/server/auth-providers";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("loginTitle"), robots: { index: false } };
}

const safe = (v: unknown) => (typeof v === "string" && v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") ? v : undefined);

export default async function LoginPage({ params, searchParams }: PageProps<"/[locale]/login">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("auth");
  const sp = await searchParams;
  const next = safe(sp.next);
  const google = await googleLoginEnabled();
  const prefix = locale === "ru" ? "/ru" : "";
  // OAuth returns to a plain URL, so include the locale prefix in the destination.
  const googleNext = next ? `${prefix}${next}` : `${prefix}/account`;

  return (
    <Container className="flex min-h-[70dvh] items-center justify-center py-16">
      <Card className="w-full max-w-md p-8 sm:p-10">
        <h1 className="font-display text-4xl font-semibold">{t("loginTitle")}</h1>
        <p className="mb-8 mt-2 text-muted">{t("loginSubtitle")}</p>
        {sp.error === "google" && <p role="alert" className="mb-4 rounded-xl bg-burgundy-50 p-3 text-sm text-burgundy-700">{t("googleFailed")}</p>}

        <PhoneTelegramLogin next={next} />

        {google && (
          <>
            <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-widest text-muted">
              <span className="h-px flex-1 bg-border" /> {t("or")} <span className="h-px flex-1 bg-border" />
            </div>
            <GoogleLogin next={googleNext} />
          </>
        )}

        <details className="mt-8 border-t border-border pt-5">
          <summary className="cursor-pointer text-sm font-semibold text-muted hover:text-chocolate-900">{t("staffEntry")}</summary>
          <div className="mt-4">
            <StaffLoginForm next={next} />
          </div>
        </details>
      </Card>
    </Container>
  );
}
