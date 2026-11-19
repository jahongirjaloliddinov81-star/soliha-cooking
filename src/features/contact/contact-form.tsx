"use client";

import { CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Textarea } from "@/components/ui/primitives";
import type { ActionResult } from "@/lib/errors";
import { sendContactMessage } from "@/server/actions/contact";

export function ContactForm({ defaultName, defaultPhone }: { defaultName?: string; defaultPhone?: string }) {
  const t = useTranslations("contact");
  const tv = useTranslations("validation");
  const te = useTranslations("errors");
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(sendContactMessage, undefined);

  if (state?.ok) {
    return (
      <div className="rounded-[var(--radius-card)] bg-white p-8 text-center shadow-soft" role="status">
        <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden />
        <p className="mt-4 font-display text-3xl font-semibold">{t("sentTitle")}</p>
        <p className="mt-2 text-muted">{t("sentText")}</p>
      </div>
    );
  }
  const f = state && !state.ok ? state.fields ?? {} : {};
  return (
    <form action={action} className="space-y-5 rounded-[var(--radius-card)] bg-white p-6 shadow-soft sm:p-8" noValidate>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="c-name">{t("name")}</Label>
          <Input id="c-name" name="name" required minLength={2} maxLength={120} defaultValue={defaultName} aria-invalid={!!f.name} aria-describedby="c-name-e" autoComplete="name" />
          <FieldError id="c-name-e">{f.name && tv("minLength", { min: 2 })}</FieldError>
        </div>
        <div>
          <Label htmlFor="c-phone">{t("phone")}</Label>
          <Input id="c-phone" name="phone" type="tel" required inputMode="tel" placeholder="+998 90 123 45 67" defaultValue={defaultPhone} aria-invalid={!!f.phone} aria-describedby="c-phone-e" autoComplete="tel" />
          <FieldError id="c-phone-e">{f.phone && tv("phone")}</FieldError>
        </div>
      </div>
      <div>
        <Label htmlFor="c-msg">{t("message")}</Label>
        <Textarea id="c-msg" name="message" required minLength={5} maxLength={2000} aria-invalid={!!f.message} aria-describedby="c-msg-e" />
        <FieldError id="c-msg-e">{f.message && tv("minLength", { min: 5 })}</FieldError>
      </div>
      {state && !state.ok && state.error !== "VALIDATION" && <FieldError>{te(state.error === "RATE_LIMITED" ? "RATE_LIMITED" : "generic")}</FieldError>}
      <Button type="submit" size="lg" loading={pending}>{t("send")}</Button>
    </form>
  );
}
