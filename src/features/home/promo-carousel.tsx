"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type Slide = { id: string; title: string; subtitle: string | null; image: string | null; href: string | null; demo: boolean };

/** Promotion slider managed in Admin → Discounts & promotions ("home banner"). */
export function PromoCarousel({ slides }: { slides: Slide[] }) {
  const t = useTranslations("home");
  const tc = useTranslations("common");
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = slides.length;
  const go = useCallback((d: number) => setI((x) => (x + d + n) % n), [n]);

  useEffect(() => {
    if (n < 2 || paused || reduce) return;
    const id = setInterval(() => go(1), 6000);
    return () => clearInterval(id);
  }, [n, paused, reduce, go]);

  if (!n) return null;
  const s = slides[i];
  const body = (
    <div className="relative isolate flex h-full min-h-[15rem] items-end overflow-hidden rounded-[2rem] bg-chocolate-900 p-7 text-white sm:min-h-[22rem] sm:p-12">
      {s.image && <Image src={s.image} alt="" fill sizes="(min-width:1440px) 1400px, 100vw" className="-z-10 object-cover" priority={i === 0} />}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />
      <div className="max-w-xl">
        {s.demo && <span className="mb-3 inline-block rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-semibold text-chocolate-700">{tc("demoBadge")}</span>}
        <p className="font-display text-3xl font-black leading-tight sm:text-5xl">{s.title}</p>
        {s.subtitle && <p className="mt-3 text-base text-white/85 sm:text-lg">{s.subtitle}</p>}
        {s.href && <span className="pill-gold mt-6 h-11 px-6 text-sm">{t("promoMore")}</span>}
      </div>
    </div>
  );

  return (
    <div className="relative" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} aria-roledescription="carousel">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={s.id} initial={{ opacity: 0, scale: 0.985 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }} aria-roledescription="slide" aria-label={`${i + 1} / ${n}`}>
          {s.href ? (
            /^https?:/.test(s.href) ? <a href={s.href} target="_blank" rel="noopener noreferrer" className="block">{body}</a> : <Link href={s.href} className="block">{body}</Link>
          ) : body}
        </motion.div>
      </AnimatePresence>
      {n > 1 && (
        <>
          <div className="absolute bottom-5 right-5 flex gap-2 sm:bottom-8 sm:right-8">
            <button type="button" onClick={() => go(-1)} className="inline-flex size-11 items-center justify-center rounded-full bg-white/90 text-chocolate-900 hover:bg-white" aria-label={tc("previous")}>
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <button type="button" onClick={() => go(1)} className="inline-flex size-11 items-center justify-center rounded-full bg-white/90 text-chocolate-900 hover:bg-white" aria-label={tc("next")}>
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </div>
          <div className="mt-4 flex justify-center gap-2">
            {slides.map((x, k) => (
              <button key={x.id} type="button" onClick={() => setI(k)} aria-label={`${k + 1}`} aria-current={k === i} className={cn("h-2 rounded-full transition-all", k === i ? "w-8 bg-gold-500" : "w-2 bg-chocolate-200")} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
