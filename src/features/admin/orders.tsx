"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/primitives";
import { useRouter } from "@/i18n/navigation";
import { adminSetOrderStatus, assignCourier, setPaymentStatus } from "@/server/actions/admin/orders";

const FLOW_DELIVERY = ["received", "confirmed", "preparing", "ready", "handed_to_courier", "on_the_way", "delivered"];
const FLOW_PICKUP = ["received", "confirmed", "preparing", "ready", "picked_up"];

/** Next-step buttons + cancel-with-reason for managers (DB re-validates every change). */
export function OrderStatusControls({ orderId, status, fulfillment }: { orderId: string; status: string; fulfillment: "delivery" | "pickup" }) {
  const t = useTranslations("a");
  const to = useTranslations("orderStatus");
  const te = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const closed = ["delivered", "picked_up", "cancelled"].includes(status);
  const flow = fulfillment === "delivery" ? FLOW_DELIVERY : FLOW_PICKUP;
  const idx = flow.indexOf(status === "pending_confirmation" ? "received" : status);
  const nexts = closed ? [] : flow.slice(idx + 1, idx + 3);

  const run = (s: string, note?: string) =>
    start(async () => {
      const r = await adminSetOrderStatus(orderId, s, note);
      if (!r.ok) toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
      else {
        toast.success(t("statusChanged", { status: to(s as never) }));
        setCancelling(false);
        router.refresh();
      }
    });

  if (closed) return <p className="text-sm text-muted">{t("orderClosed")}</p>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {nexts.map((s, i) => (
          <Button key={s} variant={i === 0 ? "primary" : "outline"} loading={pending} onClick={() => run(s)}>
            → {to(s as never)}
          </Button>
        ))}
        <Button variant="ghost" className="text-burgundy-700" onClick={() => setCancelling((v) => !v)}>{t("cancelOrder")}</Button>
      </div>
      {cancelling && (
        <div className="space-y-2 rounded-xl border border-burgundy-200 bg-burgundy-50 p-3">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("cancelReason")} maxLength={500} aria-label={t("cancelReason")} />
          <Button variant="primary" loading={pending} disabled={reason.trim().length < 3} onClick={() => run("cancelled", reason.trim())}>{t("confirmCancel")}</Button>
        </div>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-muted">{t("setAnyStatus")}</summary>
        <div className="mt-2 flex flex-wrap gap-2">
          {flow.filter((s) => s !== status).map((s) => (
            <Button key={s} size="sm" variant="outline" loading={pending} onClick={() => run(s)}>{to(s as never)}</Button>
          ))}
        </div>
      </details>
    </div>
  );
}

export function CourierSelect({ orderId, current, couriers }: { orderId: string; current: string | null; couriers: { id: string; name: string }[] }) {
  const t = useTranslations("a");
  const te = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  if (!couriers.length) return <p className="text-sm text-muted">{t("noCouriers")}</p>;
  return (
    <select
      aria-label={t("courier")}
      disabled={pending}
      defaultValue={current ?? ""}
      className="h-10 w-full rounded-xl border border-border bg-white px-3 text-sm"
      onChange={(e) =>
        start(async () => {
          const r = await assignCourier(orderId, e.target.value || null);
          if (!r.ok) toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
          else { toast.success(t("saved")); router.refresh(); }
        })
      }
    >
      <option value="">{t("notAssigned")}</option>
      {couriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );
}

export function PaymentSelect({ orderId, current }: { orderId: string; current: string }) {
  const t = useTranslations("a");
  const te = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <select
      aria-label={t("payment")}
      disabled={pending}
      defaultValue={current}
      className="h-10 w-full rounded-xl border border-border bg-white px-3 text-sm"
      onChange={(e) =>
        start(async () => {
          const r = await setPaymentStatus(orderId, e.target.value as "unpaid" | "paid" | "refunded");
          if (!r.ok) toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
          else { toast.success(t("saved")); router.refresh(); }
        })
      }
    >
      {["unpaid", "paid", "refunded"].map((s) => <option key={s} value={s}>{t(`pay_${s}` as never)}</option>)}
      {!["unpaid", "paid", "refunded"].includes(current) && <option value={current}>{t(`pay_${current}` as never)}</option>}
    </select>
  );
}

export function PrintButton({ label }: { label: string }) {
  return <Button variant="outline" onClick={() => window.print()} className="print:hidden">{label}</Button>;
}
