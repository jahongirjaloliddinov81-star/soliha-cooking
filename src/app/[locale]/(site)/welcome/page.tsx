import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, Container } from "@/components/ui/primitives";
import { WelcomeForm } from "@/features/account/welcome-form";
import { redirect } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { requirePageUser } from "@/lib/auth/guards";
import { CUSTOMER_USERNAME_RE, isPlaceholderEmail, safeNext } from "@/lib/auth/identity";
import { createClient } from "@/lib/supabase/server";
import { formatPhone } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("welcome");
  return { title: t("title"), robots: { index: false } };
}

/** A username suggestion from a real (Google) email: "ali.valiyev@gmail.com" → "ali.valiyev". */
function suggestUsername(email: string | null) {
  if (!email || isPlaceholderEmail(email)) return "";
  const s = email.split("@")[0].toLowerCase().replace(/[^a-z0-9._]/g, "").replace(/^[._]+/, "").slice(0, 30);
  return CUSTOMER_USERNAME_RE.test(s) ? s : "";
}

export default async function WelcomePage({ params, searchParams }: PageProps<"/[locale]/welcome">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const next = safeNext((await searchParams).next) ?? undefined;
  const user = await requirePageUser("/welcome");
  if (user.onboarded) redirect({ href: next ?? "/account", locale });

  const t = await getTranslations("welcome");
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("full_name, phone, email").eq("id", user.id).single();

  return (
    <Container className="flex min-h-[70dvh] items-center justify-center py-16">
      <Card className="w-full max-w-md p-8 sm:p-10">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-600">{t("eyebrow")}</p>
        <h1 className="mt-2 font-display text-4xl font-semibold">{t("title")}</h1>
        <p className="mb-8 mt-2 text-muted">{t("subtitle")}</p>
        <WelcomeForm
          next={next}
          locale={locale}
          fullName={profile?.full_name ?? ""}
          username={suggestUsername(profile?.email ?? null)}
          phone={profile?.phone ? formatPhone(profile.phone) : null}
        />
      </Card>
    </Container>
  );
}
