"use client";

import { motion } from "framer-motion";
import { Heart, Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { formatMoney } from "@/lib/i18n/text";
import { cn } from "@/lib/utils";
import { toggleFavorite } from "@/server/actions/favorites";

export function Price({ current, original, from, className }: { current: number; original?: number; from?: boolean; className?: string }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("catalog");
  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-x-2", className)}>
      <span className="font-semibold text-chocolate-900">
        {from && <span className="mr-1 text-sm font-medium text-muted">{t("from")}</span>}
        {formatMoney(current, locale)}
      </span>
      {original != null && original > current && (
        <span className="text-sm text-muted line-through">{formatMoney(original, locale)}</span>
      )}
    </span>
  );
}

export function Rating({ value, count, size = "sm" }: { value: number | null; count: number; size?: "sm" | "md" }) {
  const t = useTranslations("catalog");
  if (!count || value == null) return null;
  return (
    <span className="inline-flex items-center gap-1 text-sm text-chocolate-700" aria-label={t("ratingLabel", { value: value.toFixed(1), count })}>
      <Star className={cn("fill-gold-500 text-gold-500", size === "md" ? "size-5" : "size-4")} aria-hidden />
      <span className="font-semibold">{value.toFixed(1)}</span>
      <span className="text-muted">({count})</span>
    </span>
  );
}

export function FavoriteButton({ productId, initial, className }: { productId: string; initial: boolean; className?: string }) {
  const t = useTranslations("catalog");
  const router = useRouter();
  const [fav, setFav] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={fav}
      aria-label={fav ? t("removeFavorite") : t("addFavorite")}
      disabled={pending}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        start(async () => {
          const prev = fav;
          setFav(!prev);
          const r = await toggleFavorite(productId);
          if (r.needsLogin) {
            setFav(prev);
            toast(t("loginForFavorites"));
            router.push({ pathname: "/login", query: { next: window.location.pathname } });
            return;
          }
          if (!r.ok) setFav(prev);
          else setFav(!!r.favored);
        });
      }}
      className={cn(
        "inline-flex size-10 items-center justify-center rounded-full bg-white/85 shadow-soft backdrop-blur transition-colors hover:bg-white",
        className,
      )}
    >
      <motion.span key={String(fav)} initial={{ scale: 0.6 }} animate={{ scale: [0.6, 1.25, 1] }} transition={{ duration: 0.35 }}>
        <Heart className={cn("size-5", fav ? "fill-burgundy-600 text-burgundy-600" : "text-chocolate-700")} aria-hidden />
      </motion.span>
    </button>
  );
}
