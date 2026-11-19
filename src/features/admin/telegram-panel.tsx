"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { connectTelegramWebhook, processOutboxNow, sendTelegramTest, telegramStatus } from "@/server/actions/admin/settings";
import { useRouter } from "@/i18n/navigation";

type Status = { configured: boolean; bot?: string; webhook?: string; pending?: number; lastError?: string };

export function TelegramPanel({ configured, expectedUrl }: { configured: boolean; expectedUrl: string }) {
  const t = useTranslations("a");
  const te = useTranslations("errors");
  const [st, setSt] = useState<Status | null>(null);
  const [pending, start] = useTransition();
  if (!configured) return <p className="rounded-xl bg-gold-50 p-3 text-sm">{t("telegramNotConfigured")}</p>;
  const check = () => start(async () => {
    const r = await telegramStatus();
    if (!r.ok) toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
    else setSt(r.data ?? null);
  });
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" loading={pending} onClick={check}>{t("checkBot")}</Button>
        <Button size="sm" loading={pending} onClick={() => start(async () => {
          const r = await connectTelegramWebhook();
          if (!r.ok) toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
          else { toast.success(t("webhookConnected")); check(); }
        })}>{t("connectWebhook")}</Button>
      </div>
      {st && (
        <dl className="space-y-1 rounded-xl bg-ivory p-3">
          <div className="flex gap-2"><dt className="text-muted">{t("bot")}:</dt><dd>@{st.bot}</dd></div>
          <div className="flex gap-2"><dt className="text-muted">Webhook:</dt><dd className="break-all">{st.webhook || t("notConnected")} {st.webhook === expectedUrl ? "✅" : "⚠️"}</dd></div>
          <div className="flex gap-2"><dt className="text-muted">{t("pendingUpdates")}:</dt><dd>{st.pending ?? 0}</dd></div>
          {st.lastError && <div className="flex gap-2 text-burgundy-700"><dt>{t("lastError")}:</dt><dd>{st.lastError}</dd></div>}
        </dl>
      )}
      <p className="text-xs text-muted">{t("telegramChatIdHint")}</p>
    </div>
  );
}

export function TestMessageButton({ chatId }: { chatId: number }) {
  const t = useTranslations("a");
  const te = useTranslations("errors");
  const [pending, start] = useTransition();
  return (
    <Button size="sm" variant="outline" loading={pending} onClick={() => start(async () => {
      const r = await sendTelegramTest(chatId);
      if (!r.ok) toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
      else toast.success(t("testSent"));
    })}>{t("sendTest")}</Button>
  );
}

export function ProcessOutboxButton() {
  const t = useTranslations("a");
  const te = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button size="sm" loading={pending} onClick={() => start(async () => {
      const r = await processOutboxNow();
      if (!r.ok) toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
      else { toast.success(t("outboxProcessed", { sent: r.data?.sent ?? 0, failed: r.data?.failed ?? 0 })); router.refresh(); }
    })}>{t("processNow")}</Button>
  );
}
