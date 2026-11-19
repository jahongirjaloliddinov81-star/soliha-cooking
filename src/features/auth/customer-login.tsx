"use client";

import { CheckCircle2, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/client";
import { startPhoneLogin, verifyPhoneLogin } from "@/server/actions/phone-login";

type Step = { kind: "phone" } | { kind: "code"; requestId: string; mode: "sent" | "gateway" | "bot"; botUrl?: string };

/** Customers: phone number → one-time code in Telegram. No passwords, no registration form. */
export function PhoneTelegramLogin({ next }: { next?: string }) {
  const t = useTranslations("auth");
  const [step, setStep] = useState<Step>({ kind: "phone" });
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const errText = (e: string) =>
    ({
      phone: t("phoneInvalid"),
      rateLimited: t("tooManyAttempts"),
      notConfigured: t("telegramNotReady"),
      code: t("codeWrong"),
      expired: t("codeExpired"),
      tooMany: t("codeTooMany"),
    })[e] ?? t("generic");

  const sendCode = () =>
    start(async () => {
      setError(null);
      const r = await startPhoneLogin(phone);
      if (!r.ok) return setError(errText(r.error));
      setCode("");
      setStep({ kind: "code", requestId: r.requestId, mode: r.mode, botUrl: r.botUrl });
    });

  const verify = () =>
    start(async () => {
      if (step.kind !== "code") return;
      setError(null);
      const r = await verifyPhoneLogin(step.requestId, code, next);
      // On success the server redirects; we only get here on failure.
      if (r && !r.ok) setError(errText(r.error));
    });

  if (step.kind === "phone") {
    return (
      <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), sendCode())}>
        <div>
          <Label htmlFor="login-phone">{t("phone")}</Label>
          <Input id="login-phone" type="tel" inputMode="tel" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998 90 123 45 67" aria-invalid={!!error} aria-describedby={error ? "phone-error" : undefined} />
        </div>
        <FieldError id="phone-error">{error}</FieldError>
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          <Send className="size-4" aria-hidden /> {t("getCodeTelegram")}
        </Button>
        <p className="text-xs text-muted">{t("telegramHint")}</p>
      </form>
    );
  }

  return (
    <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), verify())}>
      {step.mode === "bot" ? (
        <div className="space-y-3 rounded-2xl bg-ivory p-4 text-sm">
          <p className="font-semibold">{t("botSteps")}</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>{t("botStep1")}</li>
            <li>{t("botStep2")}</li>
            <li>{t("botStep3")}</li>
          </ol>
          <a href={step.botUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-pill bg-[#229ED9] px-5 font-semibold text-white hover:brightness-110">
            <Send className="size-4" aria-hidden /> {t("openTelegram")}
          </a>
        </div>
      ) : (
        <p className="flex items-start gap-2 rounded-2xl bg-ivory p-4 text-sm" role="status">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
          {step.mode === "gateway" ? t("codeSentGateway") : t("codeSentBot")}
        </p>
      )}
      <div>
        <Label htmlFor="login-code">{t("code")}</Label>
        <Input id="login-code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="text-center text-2xl tracking-[0.5em]" aria-invalid={!!error} aria-describedby={error ? "code-error" : undefined} />
      </div>
      <FieldError id="code-error">{error}</FieldError>
      <Button type="submit" size="lg" className="w-full" loading={pending} disabled={code.length !== 6}>{t("submit")}</Button>
      <button type="button" onClick={() => (setStep({ kind: "phone" }), setError(null))} className="w-full text-center text-sm font-semibold text-burgundy-600 hover:underline">
        {t("changeNumber")}
      </button>
    </form>
  );
}

/** Google sign-in (Supabase OAuth, PKCE). Shown only when the provider is enabled in Supabase. */
export function GoogleLogin({ next }: { next: string }) {
  const t = useTranslations("auth");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  return (
    <div>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        loading={pending}
        onClick={async () => {
          setPending(true);
          setError(false);
          const { error: e } = await createClient().auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
          });
          if (e) {
            setPending(false);
            setError(true);
          }
        }}
      >
        <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
          <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z" />
          <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z" />
          <path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.1a11 11 0 0 0 0 9.9l3.7-2.8z" />
          <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z" />
        </svg>
        {t("google")}
      </Button>
      <FieldError>{error ? t("generic") : null}</FieldError>
    </div>
  );
}
