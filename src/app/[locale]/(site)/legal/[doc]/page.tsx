import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Container } from "@/components/ui/primitives";
import type { Locale } from "@/i18n/routing";
import { tr } from "@/lib/i18n/text";
import { pageMetadata } from "@/lib/seo";
import { getBusiness } from "@/server/business";
import { getContent } from "@/server/catalog";

const DOCS = { privacy: "legal.privacy", terms: "legal.terms" } as const;
type Doc = keyof typeof DOCS;

export function generateStaticParams() {
  return Object.keys(DOCS).map((doc) => ({ doc }));
}

export async function generateMetadata({ params }: PageProps<"/[locale]/legal/[doc]">): Promise<Metadata> {
  const { locale, doc } = (await params) as { locale: Locale; doc: string };
  if (!(doc in DOCS)) return {};
  const t = await getTranslations({ locale, namespace: "legal" });
  return pageMetadata({ path: `/legal/${doc}`, locale, title: t(`${doc as Doc}Title`) });
}

/** Privacy policy / Terms — editable in Admin → Content. A neutral default is shown until then. */
export default async function LegalPage({ params }: PageProps<"/[locale]/legal/[doc]">) {
  const { locale, doc } = (await params) as { locale: Locale; doc: string };
  if (!(doc in DOCS)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("legal");
  const [content, business] = await Promise.all([getContent(), getBusiness()]);
  const custom = content[DOCS[doc as Doc]];
  const phone = business?.settings.phones[0] ?? "";
  const body = custom ? tr(custom, locale) : t(`${doc as Doc}Default`, { phone });
  return (
    <Container className="max-w-3xl py-14 sm:py-20">
      <h1 className="font-display text-5xl font-semibold">{t(`${doc as Doc}Title`)}</h1>
      <div className="gold-rule mt-6 w-32" />
      <div className="mt-8 whitespace-pre-line text-lg leading-relaxed text-chocolate-700">{body}</div>
    </Container>
  );
}
