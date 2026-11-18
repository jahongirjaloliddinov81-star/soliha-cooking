import { Phone, UserRound } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { Container } from "@/components/ui/primitives";
import { Link } from "@/i18n/navigation";
import { formatPhone } from "@/lib/utils";
import type { Business } from "@/server/business";
import { LanguageSwitcher } from "./language-switcher";

/**
 * Public header. Navigation links for catalog/menu/custom cakes etc. are added
 * in Phase 2 together with their pages (no links to pages that don't exist).
 */
export async function SiteHeader({ business }: { business: Business | null }) {
  const t = await getTranslations("nav");
  const phone = business?.settings.phones[0];

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-ivory/80 backdrop-blur-xl">
      <Container className="flex h-18 items-center justify-between gap-4 py-3">
        <Link href="/" aria-label="SOLIHA COOKING" className="shrink-0">
          <Logo src={business?.settings.logo_url} priority />
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          {phone && (
            <a
              href={`tel:${phone}`}
              className="hidden items-center gap-2 rounded-pill px-3 py-2 text-sm font-semibold text-chocolate-800 transition-colors hover:text-burgundy-600 md:inline-flex"
            >
              <Phone className="size-4 text-gold-500" aria-hidden />
              {formatPhone(phone)}
            </a>
          )}
          <LanguageSwitcher />
          <Link
            href="/login"
            className="inline-flex size-10 items-center justify-center rounded-full text-chocolate-800 transition-colors hover:bg-chocolate-900/5 hover:text-burgundy-600"
            aria-label={t("login")}
          >
            <UserRound className="size-5" aria-hidden />
          </Link>
        </div>
      </Container>
    </header>
  );
}
