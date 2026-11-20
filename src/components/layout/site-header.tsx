import { getLocale } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { getSessionUser } from "@/lib/auth/guards";
import { staffHome } from "@/lib/auth/permissions";
import type { Business } from "@/server/business";
import { HeaderClient } from "./header-client";

export async function SiteHeader({ business }: { business: Business | null }) {
  const [user, locale] = await Promise.all([getSessionUser(), getLocale()]);
  const accountHref = !user ? "/login" : (staffHome(user.roles) ?? "/account");
  return (
    <HeaderClient
      logo={<Logo src={business?.settings.logo_url} className="size-12 sm:size-14" priority />}
      phone={business?.settings.phones[0]}
      city={business ? (locale === "ru" ? "Учкурган" : "Uchqo'rg'on") : undefined}
      signedIn={!!user}
      userId={user?.id}
      businessId={business?.id}
      accountHref={accountHref}
    />
  );
}
