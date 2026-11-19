"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/primitives";
import { changePassword, loginAction, type AuthState } from "@/server/actions/auth";

function useAuthError(state: AuthState) {
  const t = useTranslations("auth");
  if (!state?.error) return null;
  const map = {
    invalid: t("invalidCredentials"),
    rateLimited: t("tooManyAttempts"),
    notConfigured: t("notConfigured"),
    validation: t("checkFields"),
    phoneTaken: t("phoneTaken"),
    emailTaken: t("emailTaken"),
    generic: t("generic"),
  } as const;
  return map[state.error];
}

/** Staff sign-in: login (username) + password created by the administrator. */
export function StaffLoginForm({ next }: { next?: string }) {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState<AuthState, FormData>(loginAction, undefined);
  const message = useAuthError(state);
  return (
    <form action={action} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      <div>
        <Label htmlFor="identifier">{t("staffLogin")}</Label>
        <Input id="identifier" name="identifier" required autoComplete="username" autoCapitalize="none" aria-invalid={!!message} aria-describedby={message ? "auth-error" : undefined} />
      </div>
      <div>
        <Label htmlFor="password">{t("password")}</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required minLength={6} />
      </div>
      <FieldError id="auth-error">{message}</FieldError>
      <Button type="submit" variant="outline" className="w-full" loading={pending}>{t("submit")}</Button>
      <p className="text-xs text-muted">{t("staffForgot")}</p>
    </form>
  );
}

export function ChangePasswordForm() {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState<AuthState, FormData>(changePassword, undefined);
  const message = useAuthError(state);
  return (
    <form action={action} className="space-y-4">
      <div>
        <Label htmlFor="np">{t("newPassword")}</Label>
        <Input id="np" name="password" type="password" minLength={8} required autoComplete="new-password" />
      </div>
      <div>
        <Label htmlFor="cp">{t("confirmPassword")}</Label>
        <Input id="cp" name="confirm" type="password" minLength={8} required autoComplete="new-password" />
      </div>
      {state?.ok && <p className="text-sm font-semibold text-success" role="status">{t("passwordChanged")}</p>}
      <FieldError>{message}</FieldError>
      <Button type="submit" loading={pending}>{t("savePassword")}</Button>
    </form>
  );
}
