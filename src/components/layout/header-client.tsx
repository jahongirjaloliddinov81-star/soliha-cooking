"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Menu, Phone, ShoppingBag, UserRound, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { cartCount, useCart } from "@/features/cart/cart-store";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { Link, usePathname } from "@/i18n/navigation";
import { cn, formatPhone } from "@/lib/utils";
import { LanguageSwitcher } from "./language-switcher";
import { siteNav } from "./site-nav";

export function HeaderClient({
  logo,
  phone,
  signedIn,
  userId,
  businessId,
  accountHref,
}: {
  logo: React.ReactNode;
  phone?: string;
  signedIn: boolean;
  userId?: string;
  businessId?: string;
  accountHref: string;
}) {
  const t = useTranslations("nav");
  const tc = useTranslations("common");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const count = cartCount(useCart());
  const [bump, setBump] = useState(false);
  const prev = useRef(count);

  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (count > prev.current) {
      setBump(true);
      const id = setTimeout(() => setBump(false), 450);
      prev.current = count;
      return () => clearTimeout(id);
    }
    prev.current = count;
  }, [count]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // The menu is rendered into <body>: the header's backdrop blur would otherwise trap
  // the fixed panel inside the 72px header (panel without background over the page).
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);

  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 transition-all duration-500",
        scrolled ? "border-b border-border/70 bg-white/85 shadow-soft backdrop-blur-xl" : "bg-white/70 backdrop-blur-md",
      )}
    >
      <div className="mx-auto flex h-18 w-full max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" aria-label="SOLIHA COOKING" className="shrink-0">
          {logo}
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 xl:flex">
          {siteNav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active(n.href) ? "page" : undefined}
              className={cn(
                "relative rounded-pill px-3 py-2 text-sm font-semibold transition-colors",
                active(n.href) ? "text-burgundy-600" : "text-chocolate-700 hover:text-burgundy-600",
              )}
            >
              {t(n.key)}
              {active(n.href) && (
                <motion.span layoutId="nav-underline" className="absolute inset-x-3 -bottom-0.5 h-px bg-gold-500" />
              )}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          {phone && (
            <a
              href={`tel:${phone}`}
              className="hidden items-center gap-2 rounded-pill px-3 py-2 text-sm font-semibold text-chocolate-800 hover:text-burgundy-600 2xl:inline-flex"
            >
              <Phone className="size-4 text-gold-500" aria-hidden />
              {formatPhone(phone)}
            </a>
          )}
          <LanguageSwitcher className="hidden sm:inline-flex" />
          {signedIn && userId && businessId && <NotificationBell userId={userId} businessId={businessId} />}
          <Link
            href={accountHref}
            className="inline-flex size-10 items-center justify-center rounded-full text-chocolate-800 transition-colors hover:bg-chocolate-900/5 hover:text-burgundy-600"
            aria-label={signedIn ? t("account") : t("login")}
          >
            <UserRound className="size-5" aria-hidden />
          </Link>
          <Link
            href="/cart"
            className="relative inline-flex size-10 items-center justify-center rounded-full text-chocolate-800 transition-colors hover:bg-chocolate-900/5 hover:text-burgundy-600"
            aria-label={`${t("cart")} (${count})`}
          >
            <motion.span animate={bump ? { scale: [1, 1.25, 1], rotate: [0, -10, 0] } : {}} transition={{ duration: 0.45 }}>
              <ShoppingBag className="size-5" aria-hidden />
            </motion.span>
            {count > 0 && (
              <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-burgundy-600 px-1 text-[0.65rem] font-bold leading-5 text-white">
                {count > 99 ? "99+" : count}
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex size-10 items-center justify-center rounded-full text-chocolate-800 hover:bg-chocolate-900/5 xl:hidden"
            aria-label={tc("openMenu")}
            aria-expanded={open}
          >
            <Menu className="size-5" aria-hidden />
          </button>
        </div>
      </div>

      {mounted && createPortal(
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              className="fixed inset-0 z-50 bg-chocolate-950/40 backdrop-blur-sm xl:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label={tc("openMenu")}
              className="fixed inset-y-0 right-0 z-50 flex w-[min(22rem,88vw)] flex-col overflow-y-auto bg-white p-6 shadow-lift xl:hidden"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
            >
              <div className="flex items-center justify-between">
                <Link href="/" aria-label="SOLIHA COOKING" onClick={() => setOpen(false)}>{logo}</Link>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="inline-flex size-10 items-center justify-center rounded-full hover:bg-chocolate-900/5"
                  aria-label={tc("closeMenu")}
                >
                  <X className="size-5" aria-hidden />
                </button>
              </div>
              <nav className="mt-8 flex flex-col gap-1" aria-label="Mobile">
                {[{ href: "/", key: "home" as const }, ...siteNav].map((n, i) => (
                  <motion.div key={n.href} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * i }}>
                    <Link
                      href={n.href}
                      className={cn(
                        "block rounded-xl px-4 py-3 font-display text-2xl font-semibold",
                        active(n.href) && n.href !== "/" ? "bg-white text-burgundy-600 shadow-soft" : "text-chocolate-800 hover:bg-white/70",
                      )}
                    >
                      {t(n.key)}
                    </Link>
                  </motion.div>
                ))}
              </nav>
              <div className="mt-auto space-y-4 border-t border-border pt-6">
                <LanguageSwitcher />
                {phone && (
                  <a href={`tel:${phone}`} className="flex items-center gap-2 text-sm font-semibold">
                    <Phone className="size-4 text-gold-500" aria-hidden /> {formatPhone(phone)}
                  </a>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>,
      document.body)}
    </header>
  );
}
