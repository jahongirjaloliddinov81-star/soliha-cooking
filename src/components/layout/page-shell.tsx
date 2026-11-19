import { ChevronRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { TwoTone } from "@/components/ui/primitives";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { localeUrl } from "@/lib/seo";
import { cn } from "@/lib/utils";

type Crumb = { href?: string; label: string };

/**
 * Standard public page: breadcrumb pills, two-tone headline and a white
 * rounded sheet. Emits BreadcrumbList structured data for SEO.
 */
export async function PageShell({
  crumbs,
  a,
  b,
  lead,
  eyebrow,
  actions,
  children,
  className,
}: {
  crumbs: Crumb[];
  a: string;
  b?: string;
  lead?: ReactNode;
  eyebrow?: string;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const tn = await getTranslations("nav");
  const locale = (await getLocale()) as Locale;
  const all: Crumb[] = [{ href: "/", label: tn("home") }, ...crumbs];
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: all.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.label, ...(c.href ? { item: localeUrl(c.href, locale) } : {}) })),
  };
  return (
    <section className="px-2 pt-2 sm:px-3 sm:pt-3">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className={cn("mx-auto max-w-[90rem] rounded-[2rem] bg-white px-5 py-8 sm:px-10 sm:py-12 lg:px-14", className)}>
        <nav aria-label="Breadcrumb" className="no-scrollbar -mx-1 overflow-x-auto px-1">
          <ol className="flex w-max items-center gap-1.5 text-sm">
            {all.map((c, i) => (
              <li key={i} className="flex items-center gap-1.5">
                {i > 0 && <ChevronRight className="size-3.5 text-chocolate-300" aria-hidden />}
                {c.href && i < all.length - 1 ? (
                  <Link href={c.href} className="pill px-3.5 py-1.5 font-semibold">{c.label}</Link>
                ) : (
                  <span aria-current="page" className="rounded-full bg-chocolate-900 px-3.5 py-1.5 font-semibold text-white">{c.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
        <header className="mt-8 flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-3xl">
            {eyebrow && <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-gold-700">{eyebrow}</p>}
            <h1 className="font-display text-4xl font-black leading-[1.08] tracking-tight sm:text-6xl">
              <TwoTone a={a} b={b} />
            </h1>
            {lead && <div className="mt-4 text-lg leading-relaxed text-chocolate-500">{lead}</div>}
          </div>
          {actions}
        </header>
        {children && <div className="mt-10">{children}</div>}
      </div>
    </section>
  );
}
