"use client";

import { useTranslations } from "next-intl";
import { useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/primitives";
import { useRouter } from "@/i18n/navigation";
import type { BusinessErrorKey } from "@/lib/errors";
import type { I18nText } from "@/lib/i18n/text";

/** Any server action result, whatever its payload. */
type AnyResult = { ok: true; data?: unknown } | { ok: false; error: BusinessErrorKey | "GENERIC"; fields?: Record<string, string> };

/** Run a server action from a button: optional confirm, toast, refresh. */
export function ActionButton({
  action,
  confirm: confirmText,
  success,
  children,
  onDone,
  ...props
}: Omit<ButtonProps, "onClick" | "action"> & {
  action: () => Promise<AnyResult | void>;
  confirm?: string;
  success?: string;
  onDone?: (r: AnyResult | void) => void;
}) {
  const te = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      loading={pending}
      onClick={() => {
        if (confirmText && !window.confirm(confirmText)) return;
        start(async () => {
          const r = await action();
          if (r && !r.ok) {
            toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
            return;
          }
          if (success) toast.success(success);
          onDone?.(r);
          router.refresh();
        });
      }}
      {...props}
    >
      {children}
    </Button>
  );
}

/** Uzbek + Russian inputs for one translatable field. */
export function I18nField({
  name,
  label,
  value,
  required,
  multiline,
  maxLength = 300,
}: {
  name: string;
  label: string;
  value?: I18nText | null;
  required?: boolean;
  multiline?: boolean;
  maxLength?: number;
}) {
  const C = multiline ? Textarea : Input;
  return (
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="sr-only">{label}</legend>
      <div>
        <Label htmlFor={`${name}_uz`}>{label} <span className="text-xs text-muted">UZ</span>{required && " *"}</Label>
        <C id={`${name}_uz`} name={`${name}_uz`} defaultValue={value?.uz ?? ""} required={required} maxLength={maxLength} />
      </div>
      <div>
        <Label htmlFor={`${name}_ru`}>{label} <span className="text-xs text-muted">RU</span></Label>
        <C id={`${name}_ru`} name={`${name}_ru`} defaultValue={value?.ru ?? ""} maxLength={maxLength} />
      </div>
    </fieldset>
  );
}

export function Toggle({ name, label, defaultChecked, hint }: { name: string; label: string; defaultChecked?: boolean; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-white p-3 hover:border-gold-300">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-4 accent-burgundy-600" />
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

export function AdminCard({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-border bg-white p-5 shadow-soft ${className ?? ""}`}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="text-lg font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** Client form wrapper that calls a server action with FormData and reports the result. */
export function ActionForm({
  action,
  children,
  success,
  className,
  resetOnSuccess,
  onDone,
  confirm: confirmText,
}: {
  confirm?: string;
  action: (form: FormData) => Promise<AnyResult>;
  children: ReactNode;
  success?: string;
  className?: string;
  resetOnSuccess?: boolean;
  onDone?: (r: AnyResult) => void;
}) {
  const te = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <form
      className={className}
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirmText && !window.confirm(confirmText)) return;
        const el = e.currentTarget;
        const fd = new FormData(el);
        start(async () => {
          const r = await action(fd);
          if (!r.ok) {
            const fields = r.fields ? Object.keys(r.fields).join(", ") : "";
            toast.error(`${te(r.error === "GENERIC" ? "generic" : r.error)}${fields ? ` (${fields})` : ""}`);
            return;
          }
          if (success) toast.success(success);
          if (resetOnSuccess) el.reset();
          onDone?.(r);
          router.refresh();
        });
      }}
    >
      <fieldset disabled={pending} className="contents">{children}</fieldset>
    </form>
  );
}
