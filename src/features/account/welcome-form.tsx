"use client";

import { CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/primitives";
import type { ActionResult } from "@/lib/errors";
import { completeSignup } from "@/server/actions/account";

const today = () => new Date().toISOString().slice(0, 10);

/** Step after the first login: name, @username, optional birthday (and phone for Google accounts). */
export function WelcomeForm({ next, locale, fullName, username, phone }: { next?: string; locale: string; fullName: string; username: string; phone: string | null }) {
  const t = useTranslations("welcome");
  const tv = useTranslations("validation");
  const te = useTranslations("errors");
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(completeSignup, undefined);
  const f = state && !state.ok ? state.fields ?? {} : {};
  const general = state && !state.ok && state.error !== "VALIDATION" ? te(state.error === "GENERIC" ? "generic" : state.error) : null;

  return (
    <form action={action} className="space-y-5">
      {next && <input type="hidden" name="next" value={next} />}
      {phone && (
        <p className="flex items-center gap-2 rounded-2xl bg-ivory p-3 text-sm">
          <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />
          {t("phoneVerified", { phone })}
        </p>
      )}
      <div>
        <Label htmlFor="w-name">{t("fullName")}</Label>
        <Input id="w-name" name="fullName" defaultValue={fullName} required minLength={2} maxLength={120} autoComplete="name" placeholder={t("fullNamePlaceholder")} aria-invalid={!!f.fullName} />
        <FieldError>{f.fullName && tv("minLength", { min: 2 })}</FieldError>
      </div>
      <div>
        <Label htmlFor="w-username">{t("username")}</Label>
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-chocolate-400">@</span>
          <Input id="w-username" name="username" defaultValue={username} required minLength={3} maxLength={30} autoCapitalize="none" autoComplete="username" spellCheck={false} className="pl-8" placeholder="malika_02" aria-invalid={!!f.username} aria-describedby="w-username-hint" />
        </div>
        <p id="w-username-hint" className="mt-1 text-xs text-muted">{t("usernameHint")}</p>
        <FieldError>{f.username && (f.username === "taken" ? t("usernameTaken") : t("usernameInvalid"))}</FieldError>
      </div>
      {!phone && (
        <div>
          <Label htmlFor="w-phone">{t("phoneOptional")}</Label>
          <Input id="w-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+998 90 123 45 67" aria-invalid={!!f.phone} />
          <FieldError>{f.phone && (f.phone === "taken" ? t("phoneTaken") : tv("phone"))}</FieldError>
        </div>
      )}
      <div>
        <Label htmlFor="w-birth">{t("birthDate")}</Label>
        <Input id="w-birth" name="birthDate" type="date" min="1900-01-01" max={today()} aria-invalid={!!f.birthDate} />
        <FieldError>{f.birthDate && t("birthDateInvalid")}</FieldError>
      </div>
      <div>
        <Label htmlFor="w-locale">{t("language")}</Label>
        <select id="w-locale" name="preferredLocale" defaultValue={locale} className="h-12 w-full rounded-xl border border-border bg-white px-4">
          <option value="uz">O&apos;zbekcha</option>
          <option value="ru">Русский</option>
        </select>
      </div>
      <FieldError>{general}</FieldError>
      <Button type="submit" size="lg" className="w-full" loading={pending}>{t("submit")}</Button>
    </form>
  );
}
