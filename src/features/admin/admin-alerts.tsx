"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Bell, CakeSlice, CalendarClock, Mail, ShoppingBag, Volume2, VolumeX } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Link, useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { adminAlerts, type AlertItem, type AlertSummary } from "@/server/actions/admin/alerts";

const ICON = { order: ShoppingBag, cake: CakeSlice, reservation: CalendarClock, message: Mail } as const;
const POLL_MS = 20_000;

/** Short two-tone chime (Web Audio, no file to load). */
function chime() {
  try {
    const ctx = new AudioContext();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.18);
      o.stop(ctx.currentTime + i * 0.18 + 0.4);
    });
  } catch {
    // audio not allowed until the page was clicked once — the toast still shows
  }
}

/**
 * Admin notification centre: live count of everything waiting (new orders, cake requests,
 * reservations, messages). New items pop up instantly (Supabase Realtime on orders + a
 * 20-second check for the rest), play a chime and refresh the sidebar badges.
 */
export function AdminAlerts({ businessId }: { businessId: string }) {
  const t = useTranslations("alerts");
  const locale = useLocale();
  const router = useRouter();
  const [data, setData] = useState<AlertSummary | null>(null);
  const [open, setOpen] = useState(false);
  const [sound, setSound] = useState(() => {
    try {
      return typeof window === "undefined" || localStorage.getItem("admin-sound") !== "off";
    } catch {
      return true;
    }
  });
  const seen = useRef<Set<string> | null>(null);
  const soundRef = useRef(sound);
  const box = useRef<HTMLDivElement>(null);

  const label = useCallback(
    (i: AlertItem) => (i.kind === "message" ? t("message", { name: i.name }) : t(i.kind, { number: i.number, name: i.name })),
    [t],
  );

  const refresh = useCallback(async () => {
    const next = await adminAlerts().catch(() => null);
    if (!next) return;
    const fresh = seen.current ? next.items.filter((i) => !seen.current!.has(i.key)) : [];
    seen.current = new Set([...(seen.current ?? []), ...next.items.map((i) => i.key)]);
    setData(next);
    if (fresh.length) {
      if (soundRef.current) chime();
      for (const i of fresh.slice(0, 3)) {
        toast(t("newTitle"), { description: label(i), action: { label: t("open"), onClick: () => router.push(i.href) }, duration: 10_000 });
      }
      router.refresh(); // sidebar badges, tables
    }
  }, [label, router, t]);

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const id = setInterval(() => void refresh(), POLL_MS);
    const supabase = createClient();
    const channel = supabase
      .channel(`admin-alerts:${businessId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "orders", filter: `business_id=eq.${businessId}` }, () => void refresh())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "custom_cake_requests", filter: `business_id=eq.${businessId}` }, () => void refresh())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "reservations", filter: `business_id=eq.${businessId}` }, () => void refresh())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "contact_messages", filter: `business_id=eq.${businessId}` }, () => void refresh())
      .subscribe();
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
      void supabase.removeChannel(channel);
    };
  }, [businessId, refresh]);

  const total = data ? data.counts.orders + data.counts.cakes + data.counts.reservations + data.counts.messages : 0;

  // Browser tab shows the number waiting: "(3) Boshqaruv paneli"
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s*/, "");
    document.title = total ? `(${total}) ${base}` : base;
  }, [total]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    soundRef.current = next;
    try {
      localStorage.setItem("admin-sound", next ? "on" : "off");
    } catch {
      // ignore
    }
    if (next) chime();
  };

  const fmt = new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
  const chips = data
    ? ([
        ["orders", data.counts.orders, "/admin/orders"],
        ["cakes", data.counts.cakes, "/admin/custom-cakes"],
        ["reservations", data.counts.reservations, "/admin/reservations"],
        ["messages", data.counts.messages, "/admin/messages"],
      ] as const)
    : [];

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex size-10 items-center justify-center rounded-full hover:bg-chocolate-900/5"
        aria-label={t("title", { count: total })}
        aria-expanded={open}
      >
        <Bell className={cn("size-5", total > 0 && "text-burgundy-600")} aria-hidden />
        {total > 0 && (
          <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-burgundy-600 px-1 text-[0.65rem] font-bold leading-5 text-white">
            {total > 99 ? "99+" : total}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="absolute right-0 z-50 mt-2 w-[min(24rem,90vw)] overflow-hidden rounded-2xl border border-border bg-white shadow-lift"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <p className="font-semibold">{t("heading")}</p>
              <button type="button" onClick={toggleSound} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted hover:bg-ivory" aria-pressed={sound}>
                {sound ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />} {sound ? t("soundOn") : t("soundOff")}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 border-b border-border p-3">
              {chips.map(([k, n, href]) => (
                <Link key={k} href={href} onClick={() => setOpen(false)} className={cn("rounded-xl px-3 py-2 text-sm", n > 0 ? "bg-burgundy-50 text-burgundy-700" : "bg-ivory text-muted")}>
                  <span className="block text-xl font-semibold tabular-nums">{n}</span>
                  {t(`count_${k}`)}
                </Link>
              ))}
            </div>
            {!data?.items.length ? (
              <p className="p-6 text-center text-sm text-muted">{t("empty")}</p>
            ) : (
              <ul className="max-h-80 overflow-y-auto">
                {data.items.map((i) => {
                  const Icon = ICON[i.kind];
                  return (
                    <li key={i.key}>
                      <Link href={i.href} onClick={() => setOpen(false)} className="flex items-start gap-3 px-4 py-3 hover:bg-ivory">
                        <Icon className="mt-0.5 size-4 shrink-0 text-gold-600" aria-hidden />
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="block truncate font-medium">{label(i)}</span>
                          <span className="text-xs text-muted">{fmt.format(new Date(i.created_at))}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
