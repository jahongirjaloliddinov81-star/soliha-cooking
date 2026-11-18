"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/primitives";
import { loginAction, type LoginState } from "@/server/actions/auth";

export function LoginForm({ next }: { next?: string }) {
  const t = useTranslations("auth");
  const tv = useTranslations("validation");
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, undefined);

  const message =
    state?.error === "invalid" ? t("invalidCredentials")
    : state?.error === "rateLimited" ? t("tooManyAttempts")
    : state?.error === "notConfigured" ? t("notConfigured")
    : state?.error === "validation" ? tv("email")
    : null;

  return (
    <form action={action} className="space-y-5" noValidate={false}>
      {next && <input type="hidden" name="next" value={next} />}
      <div>
        <Label htmlFor="email">{t("email")}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required maxLength={254}
          aria-invalid={state?.error ? true : undefined} aria-describedby={message ? "login-error" : undefined} />
      </div>
      <div>
        <Label htmlFor="password">{t("password")}</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required minLength={6} />
      </div>
      <FieldError id="login-error">{message}</FieldError>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        {t("submit")}
      </Button>
    </form>
  );
}
