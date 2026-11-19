"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { courierSetOrderStatus } from "@/server/actions/admin/orders";

const NEXT: Record<string, "handed_to_courier" | "on_the_way" | "delivered"> = { ready: "handed_to_courier", handed_to_courier: "on_the_way", on_the_way: "delivered" };

export function CourierAction({ orderId, status }: { orderId: string; status: string }) {
  const t = useTranslations("k");
  const to = useTranslations("orderStatus");
  const te = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  const next = NEXT[status];
  if (!next) return <p className="text-sm text-muted">{["confirmed", "preparing", "received", "pending_confirmation"].includes(status) ? t("notReadyYet") : ""}</p>;
  return (
    <Button size="lg" className="w-full" loading={pending} onClick={() => {
      if (next === "delivered" && !window.confirm(t("confirmDelivered"))) return;
      start(async () => {
        const r = await courierSetOrderStatus(orderId, next);
        if (!r.ok) toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
        else { toast.success(to(next)); router.refresh(); }
      });
    }}>→ {to(next)}</Button>
  );
}
