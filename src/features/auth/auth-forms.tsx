"use client";

import { CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/primitives";
import { Link } from "@/i18n/navigation";
import { changePassword, loginAction, registerAction, requestPasswordReset, type AuthState } from "@/server/actions/auth";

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

export function LoginForm({ next }: { next?: string }) {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState<AuthState, FormData>(loginAction, undefined);
  const message = useAuthError(state);
  return (
    <form action={action} className="space-y-5">
      {next && <input type="hidden" name="next" value={next} />}
      <div>
        <Label htmlFor="identifier">{t("identifier")}</Label>
        <Input id="identifier" name="identifier" required autoComplete="username" placeholder={t("identifierPlaceholder")} aria-invalid={!!message} aria-describedby={message ? "auth-error" : undefined} />
      </div>
      <div>
        <div className="flex items-center justify-between">
          <Label htmlFor="password">{t("password")}</Label>
          <Link href="/forgot-password" className="mb-1.5 text-xs font-semibold text-burgundy-600 hover:underline">{t("forgot")}</Link>
        </div>
        <Input id="password" name="password" type="password" autoComplete="current-password" required minLength={6} />
      </div>
      <FieldError id="auth-error">{message}</FieldError>
      <Button type="submit" size="lg" className="w-full" loading={pending}>{t("submit")}</Button>
      <p className="text-center text-sm text-muted">
        {t("noAccount")} <Link href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"} className="font-semibold text-burgundy-600 hover:underline">{t("registerLink")}</Link>
      </p>
    </form>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  const t = useTranslations("auth");
  const tv = useTranslations("validation");
  const [state, action, pending] = useActionState<AuthState, FormData>(registerAction, undefined);
  const message = useAuthError(state);
  const f = state?.fields ?? {};
  return (
    <form action={action} className="space-y-5">
      {next && <input type="hidden" name="next" value={next} />}
      <div>
        <Label htmlFor="fullName">{t("fullName")}</Label>
        <Input id="fullName" name="fullName" required minLength={2} maxLength={120} autoComplete="name" aria-invalid={!!f.fullName} />
        <FieldError>{f.fullName && tv("minLength", { min: 2 })}</FieldError>
      </div>
      <div>
        <Label htmlFor="phone">{t("phone")}</Label>
        <Input id="phone" name="phone" type="tel" required inputMode="tel" placeholder="+998 90 123 45 67" autoComplete="tel" aria-invalid={!!f.phone} />
        <FieldError>{f.phone && tv("phone")}</FieldError>
      </div>
      <div>
        <Label htmlFor="email">{t("emailOptional")}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" aria-invalid={!!f.email} />
        <FieldError>{f.email && tv("email")}</FieldError>
      </div>
      <div>
        <Label htmlFor="password">{t("password")}</Label>
        <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" aria-invalid={!!f.password} />
        <p className="mt-1 text-xs text-muted">{tv("minLength", { min: 8 })}</p>
      </div>
      <FieldError>{state?.error && state.error !== "validation" ? message : null}</FieldError>
      <Button type="submit" size="lg" className="w-full" loading={pending}>{t("register")}</Button>
      <p className="text-center text-sm text-muted">
        {t("haveAccount")} <Link href="/login" className="font-semibold text-burgundy-600 hover:underline">{t("submit")}</Link>
      </p>
    </form>
  );
}

export function ForgotForm() {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState<AuthState, FormData>(requestPasswordReset, undefined);
  const message = useAuthError(state);
  if (state?.ok) {
    return (
      <div className="text-center" role="status">
        <CheckCircle2 className="mx-auto size-10 text-success" aria-hidden />
        <p className="mt-3">{t("resetSent")}</p>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-5">
      <p className="text-sm text-muted">{t("forgotText")}</p>
      <div>
        <Label htmlFor="email">{t("email")}</Label>
        <Input id="email" name="email" type="email" required autoComplete="email" />
      </div>
      <FieldError>{message}</FieldError>
      <Button type="submit" size="lg" className="w-full" loading={pending}>{t("sendReset")}</Button>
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
