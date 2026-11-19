"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { TelegramLinkButton } from "@/features/telegram/link-button";
import { createMyTelegramLink, setTelegramPreferences, unlinkMyTelegram } from "@/server/actions/telegram";

type Linked = { name: string; orders: boolean; marketing: boolean; blocked: boolean } | null;

/** Account → Telegram: connect, notification preferences, disconnect. */
export function TelegramCard({ linked, staff, configured }: { linked: Linked; staff: boolean; configured: boolean }) {
  const t = useTranslations("telegram");
  const te = useTranslations("errors");
  const [orders, setOrders] = useState(linked?.orders ?? true);
  const [marketing, setMarketing] = useState(linked?.marketing ?? false);
  const [pending, start] = useTransition();

  if (!configured) return null;
  if (!linked) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted">{staff ? t("staffHint") : t("notConnected")}</p>
        <TelegramLinkButton action={createMyTelegramLink} label={t("connect")} />
      </div>
    );
  }

  const save = (next: { orders: boolean; marketing: boolean }) =>
    start(async () => {
      const r = await setTelegramPreferences(next);
      if (r.ok) toast.success(t("saved"));
      else toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
    });

  return (
    <div className="space-y-4">
      <p className="text-sm">✅ {t("connectedAs", { name: linked.name })}</p>
      {linked.blocked && <p className="rounded-xl bg-gold-50 p-3 text-sm">{t("blocked")}</p>}
      <div className="space-y-2">
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="size-4 accent-burgundy-600" checked={orders} disabled={pending} onChange={(e) => { setOrders(e.target.checked); save({ orders: e.target.checked, marketing }); }} />
          {t("orders")}
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="size-4 accent-burgundy-600" checked={marketing} disabled={pending} onChange={(e) => { setMarketing(e.target.checked); save({ orders, marketing: e.target.checked }); }} />
          {t("marketing")}
        </label>
      </div>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="text-burgundy-700"
        loading={pending}
        onClick={() => {
          if (!window.confirm(t("confirmUnlink"))) return;
          start(async () => {
            const r = await unlinkMyTelegram();
            if (r.ok) toast.success(t("saved"));
            else toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
          });
        }}
      >
        {t("unlink")}
      </Button>
    </div>
  );
}
