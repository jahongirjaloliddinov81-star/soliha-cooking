"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import type { Locale } from "@/i18n/routing";
import { tr, type I18nText } from "@/lib/i18n/text";

type Img = { id: string; src: string; caption: I18nText | null; is_demo: boolean };

/** Masonry gallery with keyboard-accessible lightbox. */
export function GalleryGrid({ images }: { images: Img[] }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("common");
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const step = useCallback((d: number) => setOpen((i) => (i == null ? i : (i + d + images.length) % images.length)), [images.length]);

  useEffect(() => {
    if (open == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, close, step]);

  return (
    <>
      <div className="columns-2 gap-4 md:columns-3 [&>*]:mb-4">
        {images.map((g, i) => (
          <button key={g.id} type="button" onClick={() => setOpen(i)} className="group relative block w-full overflow-hidden rounded-[1.5rem] shadow-soft">
            <Image
              src={g.src}
              alt={g.caption ? tr(g.caption, locale) : ""}
              width={800}
              height={i % 3 === 1 ? 1000 : 700}
              sizes="(min-width:768px) 33vw, 50vw"
              className="h-auto w-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
            {g.is_demo && <span className="absolute left-3 top-3 rounded-pill bg-white/90 px-2.5 py-0.5 text-xs font-semibold">{t("demoBadge")}</span>}
          </button>
        ))}
      </div>
      <AnimatePresence>
        {open != null && images[open] && (
          <motion.div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-chocolate-950/90 p-4 backdrop-blur"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
          >
            <button type="button" onClick={close} className="absolute right-4 top-4 inline-flex size-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label={t("close")}>
              <X className="size-5" aria-hidden />
            </button>
            <button type="button" onClick={(e) => { e.stopPropagation(); step(-1); }} className="absolute left-4 inline-flex size-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="←">
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <motion.figure key={open} initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative max-h-[85vh] w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
              <div className="relative h-[75vh] w-full">
                <Image src={images[open].src} alt={images[open].caption ? tr(images[open].caption!, locale) : ""} fill sizes="90vw" className="object-contain" />
              </div>
              {images[open].caption && <figcaption className="mt-3 text-center text-white">{tr(images[open].caption!, locale)}</figcaption>}
            </motion.figure>
            <button type="button" onClick={(e) => { e.stopPropagation(); step(1); }} className="absolute right-4 inline-flex size-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label="→">
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
