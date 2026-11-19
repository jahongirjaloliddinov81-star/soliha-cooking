"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Bell } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { tr, type I18nText } from "@/lib/i18n/text";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Notice = { id: string; title: I18nText; body: I18nText | null; link: string | null; read_at: string | null; created_at: string };

/** In-app notification center with live updates (Supabase Realtime, RLS-filtered). */
export function NotificationBell({ userId, businessId }: { userId: string; businessId: string }) {
  const t = useTranslations("notifications");
  const locale = useLocale() as Locale;
  const [items, setItems] = useState<Notice[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unread = items.filter((n) => !n.read_at).length;

  useEffect(() => {
    const supabase = createClient();
    void supabase
      .from("notifications")
      .select("id, title, body, link, read_at, created_at")
      .eq("user_id", userId)
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data }) => setItems((data ?? []) as Notice[]));
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, (payload) => {
        setItems((prev) => [payload.new as Notice, ...prev].slice(0, 20));
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, businessId]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  async function markAllRead() {
    const ids = items.filter((n) => !n.read_at).map((n) => n.id);
    if (!ids.length) return;
    const now = new Date().toISOString();
    setItems((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: now })));
    await createClient().from("notifications").update({ read_at: now }).in("id", ids);
  }

  const fmt = new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { dateStyle: "short", timeStyle: "short" });

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative inline-flex size-10 items-center justify-center rounded-full text-chocolate-800 hover:bg-chocolate-900/5 hover:text-burgundy-600"
        aria-label={`${t("title")}${unread ? ` (${unread})` : ""}`}
        aria-expanded={open}
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && <span className="absolute right-2 top-2 size-2.5 rounded-full bg-burgundy-600 ring-2 ring-ivory" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            className="absolute right-0 top-12 z-50 w-[min(22rem,90vw)] overflow-hidden rounded-2xl border border-border bg-white shadow-lift"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <p className="font-semibold">{t("title")}</p>
              {unread > 0 && (
                <button type="button" onClick={markAllRead} className="text-xs font-semibold text-burgundy-600 hover:underline">
                  {t("markAllRead")}
                </button>
              )}
            </div>
            <ul className="max-h-96 overflow-y-auto">
              {items.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">{t("empty")}</li>}
              {items.map((n) => (
                <li key={n.id} className={cn("border-b border-border/60 last:border-0", !n.read_at && "bg-cream/60")}>
                  <Link href={n.link ?? "/account"} className="block px-4 py-3 hover:bg-cream" onClick={() => setOpen(false)}>
                    <p className="text-sm font-semibold">{tr(n.title, locale)}</p>
                    {n.body && <p className="mt-0.5 text-sm text-chocolate-600">{tr(n.body, locale)}</p>}
                    <p className="mt-1 text-xs text-muted">{fmt.format(new Date(n.created_at))}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
