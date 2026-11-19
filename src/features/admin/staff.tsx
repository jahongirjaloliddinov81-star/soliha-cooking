"use client";

import { Copy, Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/primitives";
import { resetStaffPassword } from "@/server/actions/admin/settings";

export function PasswordInput({ id, name }: { id: string; name: string }) {
  const t = useTranslations("a");
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} name={name} type={show ? "text" : "password"} required minLength={8} maxLength={200} autoComplete="new-password" className="pr-11" />
      <button type="button" onClick={() => setShow((v) => !v)} className="absolute inset-y-0 right-2 my-auto h-8 rounded-lg px-2 text-muted hover:text-chocolate-900" aria-label={show ? t("hidePassword") : t("showPassword")}>
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/** Generates a new random password; it is shown once here and never stored. */
export function ResetPasswordButton({ memberId, username }: { memberId: string; username: string }) {
  const t = useTranslations("a");
  const te = useTranslations("errors");
  const [pwd, setPwd] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div>
      <Button size="sm" variant="outline" loading={pending} onClick={() => {
        if (!window.confirm(t("confirmResetPassword"))) return;
        start(async () => {
          const r = await resetStaffPassword(memberId);
          if (!r.ok) toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
          else setPwd(r.data?.password ?? null);
        });
      }}>{t("resetPassword")}</Button>
      {pwd && (
        <div className="mt-2 rounded-xl border border-gold-300 bg-gold-50 p-3 text-sm">
          <p>{t("newPasswordOnce")}</p>
          <p className="mt-1 font-mono">{t("login")}: <b>{username}</b> · {t("password")}: <b>{pwd}</b>
            <button type="button" className="ml-2 align-middle text-muted hover:text-chocolate-900" aria-label={t("copy")} onClick={() => navigator.clipboard.writeText(`${username} / ${pwd}`).then(() => toast.success(t("copied")))}><Copy className="inline size-4" /></button>
          </p>
        </div>
      )}
    </div>
  );
}
