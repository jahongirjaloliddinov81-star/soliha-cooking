"use client";

import { AlarmClock, Bell, BellOff, Cake, Check, ChefHat, Clock, NotebookPen, ShoppingBag, Truck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { tr, type I18nText } from "@/lib/i18n/text";
import type { Locale } from "@/i18n/routing";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { kitchenAccept, kitchenNote, kitchenSetOrderStatus } from "@/server/actions/admin/orders";

export type Ticket = {
  order_id: string; order_number: string; customer_name: string; fulfillment: "delivery" | "pickup"; status: string;
  items: { name: I18nText; variant: I18nText | null; weight_grams: number | null; quantity: number; note: string | null }[];
  customer_note: string | null; is_custom_cake: boolean; due_at: string | null; order_created_at: string;
  accepted_at: string | null; kitchen_note: string | null;
};

const COLUMNS = [
  { key: "new", statuses: ["received", "pending_confirmation", "confirmed"] },
  { key: "preparing", statuses: ["preparing"] },
  { key: "ready", statuses: ["ready"] },
] as const;

function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.25].forEach((delay) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime + delay);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + delay);
      o.stop(ctx.currentTime + delay + 0.2);
    });
  } catch {
    /* audio unavailable */
  }
}

const readSound = () => {
  if (typeof window === "undefined") return true;
  try { return localStorage.getItem("kitchen-sound") !== "off"; } catch { return true; }
};

export function KitchenBoard({ tickets, businessId, urgentMinutes, locale, canConfirm }: { tickets: Ticket[]; businessId: string; urgentMinutes: number; locale: Locale; canConfirm: boolean }) {
  const t = useTranslations("k");
  const router = useRouter();
  const [sound, setSound] = useState(readSound);
  const [now, setNow] = useState(() => Date.now());
  const [live, setLive] = useState(false);
  const known = useRef(new Set(tickets.map((x) => x.order_id)));
  const soundRef = useRef(sound);
  useEffect(() => { soundRef.current = sound; }, [sound]);

  // New tickets since last render → sound + toast
  useEffect(() => {
    const fresh = tickets.filter((x) => !known.current.has(x.order_id));
    if (fresh.length) {
      if (soundRef.current) beep();
      toast(t("newOrderToast", { number: fresh.map((f) => f.order_number).join(", ") }));
    }
    known.current = new Set(tickets.map((x) => x.order_id));
  }, [tickets, t]);

  // Realtime subscription + clock + safety polling
  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 300);
    };
    const channel = supabase
      .channel(`kitchen:${businessId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "kitchen_tickets", filter: `business_id=eq.${businessId}` }, refresh)
      .subscribe((s) => setLive(s === "SUBSCRIBED"));
    const clock = setInterval(() => setNow(Date.now()), 30_000);
    const poll = setInterval(() => router.refresh(), 60_000);
    return () => {
      supabase.removeChannel(channel);
      clearInterval(clock);
      clearInterval(poll);
      if (timer) clearTimeout(timer);
    };
  }, [businessId, router]);

  const toggleSound = () => {
    const v = !sound;
    setSound(v);
    try { localStorage.setItem("kitchen-sound", v ? "on" : "off"); } catch { /* ignore */ }
    if (v) beep();
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className={cn("inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold", live ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-chocolate-300")}>
          <span className={cn("size-2 rounded-full", live ? "bg-emerald-400" : "bg-chocolate-400")} /> {live ? t("live") : t("connecting")}
        </span>
        <button type="button" onClick={toggleSound} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold hover:bg-white/15" aria-pressed={sound}>
          {sound ? <Bell className="size-4" /> : <BellOff className="size-4" />} {sound ? t("soundOn") : t("soundOff")}
        </button>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {COLUMNS.map((col) => {
          const list = tickets.filter((x) => (col.statuses as readonly string[]).includes(x.status));
          return (
            <section key={col.key} aria-label={t(`col_${col.key}`)} className="rounded-2xl bg-white/5 p-3">
              <h2 className="mb-3 flex items-center justify-between px-1 text-sm font-bold uppercase tracking-wider text-chocolate-200">
                {t(`col_${col.key}`)} <span className="rounded-full bg-white/10 px-2 py-0.5 tabular-nums">{list.length}</span>
              </h2>
              <div className="space-y-3">
                {list.length === 0 && <p className="px-1 py-6 text-center text-sm text-chocolate-400">{t("empty")}</p>}
                {list.map((x) => <TicketCard key={x.order_id} x={x} now={now} urgentMinutes={urgentMinutes} locale={locale} canConfirm={canConfirm} />)}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function TicketCard({ x, now, urgentMinutes, locale, canConfirm }: { x: Ticket; now: number; urgentMinutes: number; locale: Locale; canConfirm: boolean }) {
  const t = useTranslations("k");
  const te = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(x.kitchen_note ?? "");
  const due = x.due_at ? new Date(x.due_at).getTime() : null;
  const minsLeft = due ? Math.round((due - now) / 60000) : null;
  const overdue = minsLeft != null && minsLeft < 0;
  const urgent = minsLeft != null && minsLeft <= urgentMinutes;
  const age = Math.max(0, Math.round((now - new Date(x.order_created_at).getTime()) / 60000));
  const time = (iso: string) => new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-UZ", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok?: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) toast.error(te((r.error === "GENERIC" ? "generic" : r.error) as never));
      else { if (ok) toast.success(ok); router.refresh(); }
    });

  return (
    <article className={cn("rounded-2xl bg-white p-4 text-chocolate-900 shadow-lg ring-4", overdue ? "ring-red-500" : urgent ? "ring-amber-400" : "ring-transparent")}>
      <header className="flex items-start justify-between gap-2">
        <div>
          <p className="font-display text-2xl font-bold leading-none">#{x.order_number}</p>
          <p className="mt-1 text-sm text-muted">{x.customer_name} · {age} {t("minAgo")}</p>
        </div>
        <div className="flex flex-col items-end gap-1 text-xs font-semibold">
          <span className="inline-flex items-center gap-1 rounded-full bg-ivory px-2 py-0.5">{x.fulfillment === "delivery" ? <Truck className="size-3.5" /> : <ShoppingBag className="size-3.5" />}{x.fulfillment === "delivery" ? t("delivery") : t("pickup")}</span>
          {x.is_custom_cake && <span className="inline-flex items-center gap-1 rounded-full bg-burgundy-100 px-2 py-0.5 text-burgundy-800"><Cake className="size-3.5" />{t("customCake")}</span>}
        </div>
      </header>
      {due && (
        <p className={cn("mt-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold", overdue ? "bg-red-100 text-red-800" : urgent ? "bg-amber-100 text-amber-900" : "bg-ivory")}>
          {overdue || urgent ? <AlarmClock className="size-4" /> : <Clock className="size-4" />}
          {t("due")} {time(x.due_at!)} · {overdue ? t("overdueBy", { n: -minsLeft! }) : t("inMinutes", { n: minsLeft! })}
        </p>
      )}
      <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
        {x.items.map((i, k) => (
          <li key={k} className="text-base">
            <b className="tabular-nums">{i.quantity}×</b> {tr(i.name, locale)}
            {i.variant && <span className="text-muted"> · {tr(i.variant, locale)}</span>}
            {i.weight_grams && <span className="text-muted"> · {i.weight_grams / 1000} kg</span>}
            {i.note && <span className="block text-sm text-burgundy-700">↳ {i.note}</span>}
          </li>
        ))}
      </ul>
      {x.customer_note && <p className="mt-3 rounded-lg bg-gold-50 p-2 text-sm">💬 {x.customer_note}</p>}
      {editing ? (
        <div className="mt-3 space-y-2">
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} aria-label={t("kitchenNote")} className="w-full rounded-lg border border-border p-2 text-sm" />
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => run(async () => { const r = await kitchenNote(x.order_id, note); if (r.ok) setEditing(false); return r; })} className="rounded-lg bg-chocolate-900 px-3 py-1.5 text-sm font-semibold text-white">{t("saveNote")}</button>
            <button type="button" onClick={() => setEditing(false)} className="rounded-lg px-3 py-1.5 text-sm">{t("cancel")}</button>
          </div>
        </div>
      ) : x.kitchen_note ? (
        <p className="mt-3 rounded-lg bg-ivory p-2 text-sm"><NotebookPen className="mr-1 inline size-4" />{x.kitchen_note}</p>
      ) : null}

      <footer className="mt-4 flex flex-wrap gap-2">
        {(x.status === "received" || x.status === "pending_confirmation") && !canConfirm && (
          <p className="w-full rounded-lg bg-ivory p-2 text-center text-sm text-muted">{t("awaitingConfirmation")}</p>
        )}
        {!x.accepted_at && ["received", "pending_confirmation", "confirmed"].includes(x.status) && (
          <button type="button" disabled={pending} onClick={() => run(() => kitchenAccept(x.order_id), t("accepted"))} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-chocolate-900 px-4 font-bold">
            <Check className="size-5" /> {t("accept")}
          </button>
        )}
        {(x.status === "confirmed" || (canConfirm && ["received", "pending_confirmation"].includes(x.status))) && (
          <button type="button" disabled={pending} onClick={() => run(() => kitchenSetOrderStatus(x.order_id, "preparing"))} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 font-bold text-chocolate-950 hover:bg-amber-400">
            <ChefHat className="size-5" /> {t("startPreparing")}
          </button>
        )}
        {x.status === "preparing" && (
          <button type="button" disabled={pending} onClick={() => run(() => kitchenSetOrderStatus(x.order_id, "ready"))} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 font-bold text-white hover:bg-emerald-500">
            <Check className="size-5" /> {t("markReady")}
          </button>
        )}
        {!editing && (
          <button type="button" onClick={() => setEditing(true)} className="inline-flex min-h-12 items-center gap-1 rounded-xl px-3 text-sm text-muted hover:bg-ivory" aria-label={t("kitchenNote")}>
            <NotebookPen className="size-4" /> {t("note")}
          </button>
        )}
      </footer>
      {x.accepted_at && <p className="mt-2 text-xs text-muted">✓ {t("acceptedAt")} {time(x.accepted_at)}</p>}
    </article>
  );
}
