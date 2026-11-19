"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { buttonClasses } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export function Hero({
  title,
  subtitle,
  since,
  image,
  logo,
  isDemoImage,
}: {
  title: string;
  subtitle: string;
  since: number;
  image: string | null;
  logo: React.ReactNode;
  isDemoImage: boolean;
}) {
  const t = useTranslations("home");
  const tc = useTranslations("common");
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 60, damping: 18 });
  const sy = useSpring(my, { stiffness: 60, damping: 18 });
  const rotY = useTransform(sx, [-1, 1], [-8, 8]);
  const rotX = useTransform(sy, [-1, 1], [6, -6]);
  const chipX = useTransform(sx, [-1, 1], [-14, 14]);
  const chipY = useTransform(sy, [-1, 1], [-10, 10]);
  const chipXr = useTransform(chipX, (v) => -v);
  const chipYr = useTransform(chipY, (v) => -v);

  const words = title.split(" ");

  return (
    <section
      className="relative isolate overflow-hidden"
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== "mouse") return;
        mx.set((e.clientX / window.innerWidth) * 2 - 1);
        my.set((e.clientY / window.innerHeight) * 2 - 1);
      }}
    >
      {/* Animated background */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_75%,transparent)]">
        <motion.div
          className="absolute -right-48 -top-48 size-[42rem] rounded-full bg-blush-200/60 blur-3xl"
          animate={reduce ? {} : { scale: [1, 1.08, 1], x: [0, -30, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div
          className="absolute -bottom-56 -left-40 size-[34rem] rounded-full bg-gold-100/80 blur-3xl"
          animate={reduce ? {} : { scale: [1, 1.12, 1], y: [0, -24, 0] }}
          transition={{ duration: 16, repeat: Infinity, ease: "easeInOut" }}
        />
        <svg className="absolute inset-0 h-full w-full opacity-[0.05]" aria-hidden>
          <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" /></filter>
          <rect width="100%" height="100%" filter="url(#grain)" />
        </svg>
      </div>

      <div className="mx-auto grid min-h-[calc(100dvh-4.5rem)] w-full max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-6 lg:px-8 lg:py-20">
        <div className="relative z-10">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }} className="mb-6">
            {logo}
          </motion.div>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.05 }}
            className="inline-flex items-center gap-3 text-xs font-bold uppercase tracking-[0.3em] text-gold-600"
          >
            <span className="h-px w-10 bg-gold-500" />
            {tc("since", { year: since })}
          </motion.p>
          <h1 className="mt-5 font-display text-[clamp(3.4rem,9vw,7.5rem)] font-semibold leading-[0.92] tracking-tight">
            {words.map((w, i) => (
              <motion.span
                key={i}
                className="mr-[0.22em] inline-block"
                initial={reduce ? false : { opacity: 0, y: 40, rotateX: -50 }}
                animate={{ opacity: 1, y: 0, rotateX: 0 }}
                transition={{ duration: 0.9, delay: 0.12 + i * 0.1, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: "50% 100%" }}
              >
                {i === 0 ? <span className="text-burgundy-600">{w}</span> : w}
              </motion.span>
            ))}
          </h1>
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.4 }}
            className="mt-6 max-w-xl text-lg leading-relaxed text-chocolate-600 sm:text-xl"
          >
            {subtitle}
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.5 }}
            className="mt-10 flex flex-wrap gap-3"
          >
            <Link href="/menu" className={buttonClasses("primary", "lg")}>
              {t("orderNow")} <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link href="/cafe-menu" className={buttonClasses("outline", "lg")}>
              {t("exploreMenu")}
            </Link>
          </motion.div>
        </div>

        <div className="relative mx-auto w-full max-w-[34rem] [perspective:1200px]">
          <motion.div
            style={reduce ? undefined : { rotateY: rotY, rotateX: rotX }}
            initial={{ opacity: 0, scale: 0.92, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 1.1, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="relative aspect-[4/5] [transform-style:preserve-3d]"
          >
            <div className="absolute inset-4 -z-10 translate-x-6 translate-y-6 rounded-[3rem] border border-gold-500/40" />
            <div className="relative h-full overflow-hidden rounded-[3rem] bg-cream shadow-lift">
              {image && (
                <Image src={image} alt={title} fill priority sizes="(min-width:1024px) 34rem, 90vw" className="object-cover" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-chocolate-950/35 via-transparent to-transparent" />
              {isDemoImage && (
                <span className="absolute bottom-4 right-4 rounded-pill bg-white/80 px-2.5 py-0.5 text-[0.65rem] font-semibold text-chocolate-700">
                  {tc("demoPhoto")}
                </span>
              )}
            </div>
            <motion.div
              style={reduce ? undefined : { x: chipX, y: chipY, translateZ: 60 }}
              className="glass absolute -left-4 top-10 flex items-center gap-2 rounded-2xl px-4 py-3 shadow-lift sm:-left-10"
            >
              <Sparkles className="size-5 text-gold-500" aria-hidden />
              <span className="text-sm font-semibold">{t("chipHalal")}</span>
            </motion.div>
            <motion.div
              style={reduce ? undefined : { x: chipXr, y: chipYr, translateZ: 80 }}
              className="glass-dark absolute -right-3 bottom-14 rounded-2xl px-5 py-4 text-white shadow-lift sm:-right-8"
            >
              <p className="font-display text-3xl font-semibold text-gold-300">{since}</p>
              <p className="text-xs uppercase tracking-[0.2em] text-chocolate-100">{t("chipSince")}</p>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
