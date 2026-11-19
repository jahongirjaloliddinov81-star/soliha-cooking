"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Keeps a tracking page fresh: Supabase Realtime for signed-in owners
 * (RLS lets them receive their own order changes) plus a light poll for guests.
 */
export function LiveRefresh({ table, filter, intervalMs = 20_000, active = true }: { table?: "orders"; filter?: string; intervalMs?: number; active?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => router.refresh(), intervalMs);
    let cleanup: (() => void) | undefined;
    if (table && filter) {
      const supabase = createClient();
      const ch = supabase
        .channel(`live:${table}:${filter}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table, filter }, () => router.refresh())
        .subscribe();
      cleanup = () => void supabase.removeChannel(ch);
    }
    const onVis = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      cleanup?.();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [router, table, filter, intervalMs, active]);
  return null;
}
