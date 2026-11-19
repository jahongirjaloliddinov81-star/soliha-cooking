"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { respondToQuote } from "@/server/actions/cafe";

export function QuoteResponse({ token }: { token: string }) {
  const t = useTranslations("customCake");
  const te = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  const respond = (accept: boolean) =>
    start(async () => {
      if (!accept && !confirm(t("confirmReject"))) return;
      const r = await respondToQuote(token, accept);
      if (!r.ok) toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
      else {
        toast.success(accept ? t("accepted") : t("rejectedByYou"));
        router.refresh();
      }
    });
  return (
    <div className="flex flex-wrap gap-3">
      <Button size="lg" onClick={() => respond(true)} loading={pending}>{t("acceptQuote")}</Button>
      <Button size="lg" variant="outline" onClick={() => respond(false)} disabled={pending}>{t("rejectQuote")}</Button>
    </div>
  );
}
