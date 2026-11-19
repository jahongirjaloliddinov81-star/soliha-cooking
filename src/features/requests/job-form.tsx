"use client";

import { CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Textarea } from "@/components/ui/primitives";
import type { ActionResult } from "@/lib/errors";
import { submitJobApplication } from "@/server/actions/requests";

export function JobForm({ vacancies, selected }: { vacancies: { id: string; title: string }[]; selected?: string }) {
  const t = useTranslations("careers");
  const tv = useTranslations("validation");
  const te = useTranslations("errors");
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(submitJobApplication, undefined);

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
    <form action={action} className="space-y-5 rounded-[1.75rem] bg-blush-50 p-6 sm:p-8" noValidate id="apply">
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <div>
        <Label htmlFor="jb-vac">{t("position")}</Label>
        <select id="jb-vac" name="vacancy_id" defaultValue={selected ?? ""} className="h-12 w-full rounded-xl border border-border bg-white px-4 text-sm font-semibold focus:border-gold-500 focus:outline-none">
          <option value="">{t("openApplication")}</option>
          {vacancies.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
        </select>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="jb-name">{t("name")}</Label>
          <Input id="jb-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" aria-invalid={!!f.full_name} />
          <FieldError>{f.full_name && tv("minLength", { min: 2 })}</FieldError>
        </div>
        <div>
          <Label htmlFor="jb-phone">{t("phone")}</Label>
          <Input id="jb-phone" name="phone" type="tel" inputMode="tel" required placeholder="+998 90 123 45 67" autoComplete="tel" aria-invalid={!!f.phone} />
          <FieldError>{f.phone && tv("phone")}</FieldError>
        </div>
      </div>
      <div>
        <Label htmlFor="jb-exp">{t("experience")}</Label>
        <Textarea id="jb-exp" name="experience" maxLength={2000} placeholder={t("experienceHint")} />
      </div>
      {state && !state.ok && state.error !== "VALIDATION" && <FieldError>{te(state.error === "RATE_LIMITED" ? "RATE_LIMITED" : "generic")}</FieldError>}
      <Button type="submit" variant="gold" size="lg" loading={pending}>{t("send")}</Button>
      <p className="text-xs text-chocolate-400">{t("privacyNote")}</p>
    </form>
  );
}
