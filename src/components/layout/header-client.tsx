"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, MapPin, Menu, Phone, Search, ShoppingBag, UserRound, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { cartCount, useCart } from "@/features/cart/cart-store";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { cn, formatPhone } from "@/lib/utils";
import { LanguageSwitcher } from "./language-switcher";
import { primaryNav, siteNav } from "./site-nav";

const circle = "inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-beige text-chocolate-900 transition-colors hover:bg-gold-200";

export function HeaderClient({
  logo,
  phone,
  city,
  signedIn,
  userId,
  businessId,
  accountHref,
}: {
  logo: React.ReactNode;
  phone?: string;
  city?: string;
  signedIn: boolean;
  userId?: string;
  businessId?: string;
  accountHref: string;
}) {
  const t = useTranslations("nav");
  const tc = useTranslations("common");
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);
  const [q, setQ] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const count = cartCount(useCart());
  const [bump, setBump] = useState(false);
  const prev = useRef(count);

  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
    setSearch(false);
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
  useEffect(() => {
    if (!open && !search) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setSearch(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, search]);

  // Rendered into <body>: the header's backdrop blur would otherwise trap fixed panels.
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const active = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim();
    setSearch(false);
    router.push(term ? `/menu?q=${encodeURIComponent(term)}` : "/menu");
  }

  return (
    <header className={cn("sticky top-0 z-40 transition-all duration-500", scrolled ? "bg-ivory/90 shadow-soft backdrop-blur-xl" : "bg-ivory")}>
      <div className="mx-auto flex h-20 w-full max-w-[90rem] items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
        <Link href="/" aria-label="SOLIHA COOKING" className="mr-1 shrink-0">
          {logo}
        </Link>

        {city && (
          <Link href="/locations" className="pill hidden h-11 px-4 text-sm lg:inline-flex xl:hidden 2xl:inline-flex">
            <MapPin className="size-4 text-gold-600" aria-hidden />
            {city}
          </Link>
        )}
        {phone && (
          <a href={`tel:${phone}`} className="pill hidden h-11 px-4 text-sm md:inline-flex xl:hidden 2xl:inline-flex">
            <Phone className="size-4 text-gold-600" aria-hidden />
            {formatPhone(phone)}
          </a>
        )}

        <nav aria-label="Main" className="mx-auto hidden items-center gap-0.5 xl:flex">
          {primaryNav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active(n.href) ? "page" : undefined}
              className={cn(
                "relative rounded-full px-3.5 py-2 text-sm font-semibold transition-colors",
                active(n.href) ? "bg-white text-chocolate-900 shadow-soft" : "text-chocolate-600 hover:text-chocolate-900",
              )}
            >
              {t(n.key)}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2 xl:ml-0">
          <button type="button" onClick={() => setSearch(true)} className={cn(circle, "hidden sm:inline-flex")} aria-label={tc("search")}>
            <Search className="size-[1.1rem]" aria-hidden />
          </button>
          <LanguageSwitcher className="hidden sm:inline-flex" />
          {signedIn && userId && businessId && <NotificationBell userId={userId} businessId={businessId} />}
          <Link href={accountHref} className={circle} aria-label={signedIn ? t("account") : t("login")}>
            <UserRound className="size-[1.1rem]" aria-hidden />
          </Link>
          <Link href="/cart" className="pill-gold relative h-11 px-4 text-sm" aria-label={`${t("cart")} (${count})`}>
            <motion.span animate={bump ? { scale: [1, 1.3, 1], rotate: [0, -12, 0] } : {}} transition={{ duration: 0.45 }} className="inline-flex">
              <ShoppingBag className="size-[1.1rem]" aria-hidden />
            </motion.span>
            <span className="hidden sm:inline">{t("cart")}</span>
            {count > 0 && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-chocolate-900 px-1.5 text-[0.65rem] font-bold leading-5 text-white">
                {count > 99 ? "99+" : count}
              </span>
            )}
          </Link>
          <button type="button" onClick={() => setOpen(true)} className={cn(circle, "bg-chocolate-900 text-white hover:bg-black")} aria-label={tc("openMenu")} aria-expanded={open}>
            <Menu className="size-[1.1rem]" aria-hidden />
          </button>
        </div>
      </div>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {search && (
              <motion.div key="search" className="fixed inset-0 z-50 flex items-start justify-center bg-chocolate-950/40 p-4 pt-24 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSearch(false)}>
                <motion.form
                  onSubmit={submitSearch}
                  onClick={(e) => e.stopPropagation()}
                  initial={{ y: -16, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -16, opacity: 0 }}
                  className="flex w-full max-w-2xl items-center gap-3 rounded-full bg-white p-2 pl-6 shadow-lift"
                  role="search"
                >
                  <Search className="size-5 text-gold-600" aria-hidden />
                  <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={tc("searchPlaceholder")} aria-label={tc("search")} className="h-12 flex-1 bg-transparent text-lg outline-none placeholder:text-chocolate-300" maxLength={60} />
                  <button type="submit" className="pill-gold h-12 px-6 text-sm">{tc("search")}</button>
                </motion.form>
              </motion.div>
            )}
            {open && (
              <motion.div key="menu" className="fixed inset-0 z-50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="absolute inset-0 bg-chocolate-950/45 backdrop-blur-sm" onClick={() => setOpen(false)} />
                <motion.aside
                  role="dialog"
                  aria-modal="true"
                  aria-label={tc("openMenu")}
                  className="absolute inset-y-2 right-2 flex w-[min(30rem,calc(100vw-1rem))] flex-col overflow-y-auto rounded-[2rem] bg-white p-6 shadow-lift sm:p-8"
                  initial={{ x: "105%" }}
                  animate={{ x: 0 }}
                  exit={{ x: "105%" }}
                  transition={{ type: "spring", damping: 32, stiffness: 320 }}
                >
                  <div className="flex items-center justify-between">
                    <Link href="/" aria-label="SOLIHA COOKING" onClick={() => setOpen(false)}>{logo}</Link>
                    <button type="button" onClick={() => setOpen(false)} className={circle} aria-label={tc("closeMenu")}>
                      <X className="size-5" aria-hidden />
                    </button>
                  </div>
                  <form onSubmit={submitSearch} className="mt-6 flex items-center gap-2 rounded-full bg-beige px-4 sm:hidden" role="search">
                    <Search className="size-4 text-gold-700" aria-hidden />
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tc("searchPlaceholder")} aria-label={tc("search")} className="h-11 flex-1 bg-transparent outline-none" maxLength={60} />
                  </form>
                  <nav className="mt-6 grid grid-cols-1 gap-1 sm:grid-cols-2" aria-label="Mobile">
                    {siteNav.map((n, i) => (
                      <motion.div key={n.href} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.025 * i }}>
                        <Link
                          href={n.href}
                          className={cn(
                            "group flex items-center justify-between rounded-2xl px-4 py-3 font-display text-lg font-bold transition-colors",
                            active(n.href) ? "bg-gold-500 text-chocolate-900" : "text-chocolate-800 hover:bg-beige",
                          )}
                        >
                          {t(n.key)}
                          <ArrowUpRight className="size-4 opacity-0 transition-opacity group-hover:opacity-60" aria-hidden />
                        </Link>
                      </motion.div>
                    ))}
                  </nav>
                  <div className="mt-auto space-y-4 pt-8">
                    <LanguageSwitcher />
                    {phone && (
                      <a href={`tel:${phone}`} className="block font-display text-2xl font-black">
                        <span className="tone-gold">{formatPhone(phone).slice(0, 8)}</span> {formatPhone(phone).slice(8)}
                      </a>
                    )}
                  </div>
                </motion.aside>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </header>
  );
}
