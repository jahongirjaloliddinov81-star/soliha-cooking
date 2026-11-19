"use client";

import { CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Textarea } from "@/components/ui/primitives";
import type { ActionResult } from "@/lib/errors";
import { submitCateringRequest } from "@/server/actions/requests";

export function CateringForm({ minDate }: { minDate: string }) {
  const t = useTranslations("catering");
  const tv = useTranslations("validation");
  const te = useTranslations("errors");
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(submitCateringRequest, undefined);

  if (state?.ok) {
    return (
      <div className="rounded-[1.75rem] bg-blush-50 p-10 text-center" role="status">
        <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden />
        <p className="mt-4 font-display text-3xl font-black">{t("sentTitle")}</p>
        <p className="mt-2 text-chocolate-500">{t("sentText")}</p>
      </div>
    );
  }
  const f = state && !state.ok ? (state.fields ?? {}) : {};
  return (
    <form action={action} className="space-y-5 rounded-[1.75rem] bg-blush-50 p-6 sm:p-8" noValidate>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="ct-name">{t("name")}</Label>
          <Input id="ct-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" aria-invalid={!!f.full_name} />
          <FieldError>{f.full_name && tv("minLength", { min: 2 })}</FieldError>
        </div>
        <div>
          <Label htmlFor="ct-phone">{t("phone")}</Label>
          <Input id="ct-phone" name="phone" type="tel" inputMode="tel" required placeholder="+998 90 123 45 67" autoComplete="tel" aria-invalid={!!f.phone} />
          <FieldError>{f.phone && tv("phone")}</FieldError>
        </div>
        <div>
          <Label htmlFor="ct-type">{t("eventType")}</Label>
          <Input id="ct-type" name="event_type" required minLength={2} maxLength={80} placeholder={t("eventTypeHint")} aria-invalid={!!f.event_type} />
          <FieldError>{f.event_type && tv("minLength", { min: 2 })}</FieldError>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="ct-date">{t("date")}</Label>
            <Input id="ct-date" name="event_date" type="date" required min={minDate} aria-invalid={!!f.event_date} />
            <FieldError>{f.event_date && tv("required")}</FieldError>
          </div>
          <div>
            <Label htmlFor="ct-guests">{t("guests")}</Label>
            <Input id="ct-guests" name="guests" type="number" min={1} max={5000} required inputMode="numeric" aria-invalid={!!f.guests} />
            <FieldError>{f.guests && tv("required")}</FieldError>
          </div>
        </div>
      </div>
      <div>
        <Label htmlFor="ct-req">{t("requirements")}</Label>
        <Textarea id="ct-req" name="requirements" maxLength={2000} placeholder={t("requirementsHint")} />
      </div>
      {state && !state.ok && state.error !== "VALIDATION" && (
        <FieldError>{state.error === "RATE_LIMITED" ? te("RATE_LIMITED") : state.error === "INVALID_SCHEDULE" ? t("pastDate") : te("generic")}</FieldError>
      )}
      <Button type="submit" variant="gold" size="lg" loading={pending}>{t("send")}</Button>
      <p className="text-xs text-chocolate-400">{t("privacyNote")}</p>
    </form>
  );
}
