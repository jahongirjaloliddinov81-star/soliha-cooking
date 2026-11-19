"use client";

import { Star, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Textarea } from "@/components/ui/primitives";
import type { ActionResult } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { addAddress, deleteAddress, markAllNotificationsRead, setDefaultAddress, submitReview, updateProfile } from "@/server/actions/account";

function useSaved(state: ActionResult | undefined, msg: string, reset?: () => void) {
  const te = useTranslations("errors");
  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      toast.success(msg);
      reset?.();
    } else if (state.error !== "VALIDATION") toast.error(te(state.error === "GENERIC" ? "generic" : state.error));
  }, [state, msg, reset, te]);
}

export function ProfileForm({ fullName, username, birthDate, phone, email, preferredLocale }: { fullName: string; username: string; birthDate: string; phone: string; email: string | null; preferredLocale: string }) {
  const t = useTranslations("account");
  const tw = useTranslations("welcome");
  const tv = useTranslations("validation");
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(updateProfile, undefined);
  useSaved(state, t("saved"));
  const f = state && !state.ok ? state.fields ?? {} : {};
  return (
    <form action={action} className="grid gap-5 sm:grid-cols-2">
      <div>
        <Label htmlFor="p-name">{t("fullName")}</Label>
        <Input id="p-name" name="fullName" defaultValue={fullName} required minLength={2} aria-invalid={!!f.fullName} />
        <FieldError>{f.fullName && tv("minLength", { min: 2 })}</FieldError>
      </div>
      <div>
        <Label htmlFor="p-username">{tw("username")}</Label>
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-chocolate-400">@</span>
          <Input id="p-username" name="username" defaultValue={username} minLength={3} maxLength={30} autoCapitalize="none" spellCheck={false} className="pl-8" aria-invalid={!!f.username} />
        </div>
        <FieldError>{f.username && (f.username === "taken" ? tw("usernameTaken") : tw("usernameInvalid"))}</FieldError>
      </div>
      <div>
        <Label htmlFor="p-birth">{tw("birthDate")}</Label>
        <Input id="p-birth" name="birthDate" type="date" min="1900-01-01" defaultValue={birthDate} aria-invalid={!!f.birthDate} />
        <FieldError>{f.birthDate && tw("birthDateInvalid")}</FieldError>
      </div>
      <div>
        <Label htmlFor="p-phone">{t("phone")}</Label>
        <Input id="p-phone" name="phone" type="tel" defaultValue={phone} required aria-invalid={!!f.phone} />
        <FieldError>{f.phone && (f.phone === "taken" ? t("phoneTaken") : tv("phone"))}</FieldError>
      </div>
      {email && (
        <div>
          <Label htmlFor="p-email">Email</Label>
          <Input id="p-email" value={email} disabled readOnly />
        </div>
      )}
      <div>
        <Label htmlFor="p-locale">{t("language")}</Label>
        <select id="p-locale" name="preferredLocale" defaultValue={preferredLocale} className="h-12 w-full rounded-xl border border-border bg-white px-4">
          <option value="uz">O&apos;zbekcha</option>
          <option value="ru">Русский</option>
        </select>
      </div>
      <div className="sm:col-span-2"><Button type="submit" loading={pending}>{t("save")}</Button></div>
    </form>
  );
}

export function AddressForm() {
  const t = useTranslations("account");
  const ref = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(addAddress, undefined);
  useSaved(state, t("addressSaved"), () => ref.current?.reset());
  const f = state && !state.ok ? state.fields ?? {} : {};
  return (
    <form ref={ref} action={action} className="grid gap-4 sm:grid-cols-2">
      <div>
        <Label htmlFor="a-label">{t("addressLabel")}</Label>
        <Input id="a-label" name="label" maxLength={40} placeholder={t("addressLabelPlaceholder")} />
      </div>
      <div>
        <Label htmlFor="a-district">{t("district")}</Label>
        <Input id="a-district" name="district" maxLength={120} />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="a-line">{t("addressLine")}</Label>
        <Input id="a-line" name="addressLine" required minLength={3} maxLength={300} aria-invalid={!!f.addressLine} />
        <FieldError>{f.addressLine && t("addressRequired")}</FieldError>
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="a-dir">{t("directions")}</Label>
        <Textarea id="a-dir" name="directions" maxLength={500} className="min-h-20" />
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isDefault" className="size-4 accent-burgundy-600" /> {t("makeDefault")}</label>
      <div className="sm:col-span-2"><Button type="submit" loading={pending}>{t("addAddress")}</Button></div>
    </form>
  );
}

export function AddressActions({ id, isDefault }: { id: string; isDefault: boolean }) {
  const t = useTranslations("account");
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-2">
      {!isDefault && (
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => start(() => setDefaultAddress(id))}>{t("makeDefault")}</Button>
      )}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={() => {
          if (confirm(t("confirmDelete"))) start(() => deleteAddress(id));
        }}
        aria-label={t("delete")}
      >
        <Trash2 className="size-4" aria-hidden />
      </Button>
    </div>
  );
}

export function ReviewForm({ products }: { products: { id: string; name: string }[] }) {
  const t = useTranslations("account");
  const locale = useLocale();
  const [rating, setRating] = useState(5);
  const ref = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<ActionResult | undefined, FormData>(submitReview, undefined);
  useSaved(state, t("reviewSent"), () => ref.current?.reset());
  const f = state && !state.ok ? state.fields ?? {} : {};
  return (
    <form ref={ref} action={action} className="space-y-4">
      <input type="hidden" name="rating" value={rating} />
      <input type="hidden" name="locale" value={locale} />
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t("rating")}</legend>
        <div className="flex gap-1" role="radiogroup">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n}/5`} onClick={() => setRating(n)} className="p-1">
              <Star className={cn("size-7 transition-transform hover:scale-110", n <= rating ? "fill-gold-500 text-gold-500" : "text-chocolate-200")} aria-hidden />
            </button>
          ))}
        </div>
      </fieldset>
      {products.length > 0 && (
        <div>
          <Label htmlFor="r-product">{t("reviewProduct")}</Label>
          <select id="r-product" name="productId" className="h-12 w-full rounded-xl border border-border bg-white px-4">
            <option value="">{t("reviewGeneral")}</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      )}
      <div>
        <Label htmlFor="r-body">{t("reviewText")}</Label>
        <Textarea id="r-body" name="body" required minLength={5} maxLength={2000} aria-invalid={!!f.body} />
        <FieldError>{f.body && t("reviewTooShort")}</FieldError>
      </div>
      <p className="text-xs text-muted">{t("reviewModeration")}</p>
      <Button type="submit" loading={pending}>{t("sendReview")}</Button>
    </form>
  );
}

export function MarkAllReadButton() {
  const t = useTranslations("notifications");
  const [pending, start] = useTransition();
  return (
    <Button type="button" variant="outline" size="sm" loading={pending} onClick={() => start(() => markAllNotificationsRead())}>
      {t("markAllRead")}
    </Button>
  );
}
