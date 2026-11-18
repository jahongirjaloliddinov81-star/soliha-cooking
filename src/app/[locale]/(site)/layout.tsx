import { setRequestLocale } from "next-intl/server";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { getBusiness } from "@/server/business";

export default async function SiteLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const business = await getBusiness();

  return (
    <>
      <SiteHeader business={business} />
      <main id="main">{children}</main>
      <SiteFooter business={business} />
    </>
  );
}
