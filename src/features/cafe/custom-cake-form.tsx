"use client";

import { Info, Store, Truck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ImageUploader } from "@/components/ui/image-uploader";
import { Card, FieldError, Input, Label, Textarea } from "@/components/ui/primitives";
import { useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { MAX_REFERENCE_BYTES } from "@/lib/images";
import { tr, type I18nText } from "@/lib/i18n/text";
import type { Receipt } from "@/lib/upload-client";
import { cn } from "@/lib/utils";
import { createCustomCakeRequest, type CakeInput } from "@/server/actions/cafe";

type Zone = { id: string; name: I18nText };

export function CustomCakeForm({
  notice,
  minLeadHours,
  deliveryEnabled,
  zones,
  prefill,
}: {
  notice: string;
  minLeadHours: number;
  deliveryEnabled: boolean;
  zones: Zone[];
  prefill: { name: string; phone: string };
}) {
  const t = useTranslations("customCake");
  const te = useTranslations("errors");
  const tv = useTranslations("validation");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [pending, start] = useTransition();
  const [images, setImages] = useState<Receipt[]>([]);
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [minDate] = useState(() => new Date(Date.now() + minLeadHours * 3600e3 + 5 * 3600e3).toISOString().slice(0, 10));

  const opts = (k: "types" | "shapes" | "flavors" | "fillings" | "creams" | "events") => t(`options.${k}`).split("|");

  function submit(form: FormData) {
    const v = Object.fromEntries(form) as Record<string, string>;
    const e: Record<string, string> = {};
    if ((v.customerName ?? "").trim().length < 2) e.customerName = tv("minLength", { min: 2 });
    if (!v.customerPhone) e.customerPhone = tv("phone");
    if (!v.date) e.date = tv("required");
    if (!v.time) e.time = tv("required");
    if (fulfillment === "delivery" && (v.address ?? "").trim().length < 3) e.address = tv("required");
    setErrors(e);
    if (Object.keys(e).length) return;
    const input: CakeInput = {
      customerName: v.customerName, customerPhone: v.customerPhone, cakeType: v.cakeType, shape: v.shape, size: v.size,
      weightKg: v.weightKg, portions: v.portions, flavor: v.flavor, filling: v.filling, creamType: v.creamType,
      decorationStyle: v.decorationStyle, mainColors: v.mainColors, inscription: v.inscription, eventType: v.eventType,
      date: v.date, time: v.time, fulfillment, zoneId: v.zoneId ?? "", address: v.address, directions: v.directions,
      instructions: v.instructions, images,
    };
    start(async () => {
      const r = await createCustomCakeRequest(input);
      if (!r.ok) {
        if (r.fields) setErrors(Object.fromEntries(Object.entries(r.fields).map(([k, m]) => [k, m === "phone" ? tv("phone") : tv("required")])));
        toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
        return;
      }
      router.push(`/custom-cake/${r.data.token}?new=1`);
    });
  }

  const select = (name: string, label: string, list: string[]) => (
    <div>
      <Label htmlFor={`cc-${name}`}>{label}</Label>
      <Input id={`cc-${name}`} name={name} list={`cc-${name}-list`} maxLength={120} />
      <datalist id={`cc-${name}-list`}>{list.map((o) => <option key={o} value={o} />)}</datalist>
    </div>
  );

  return (
    <form action={submit} className="space-y-8" noValidate>
      <Card className="space-y-6 p-6 sm:p-8">
        <h2 className="font-display text-3xl font-semibold">{t("sectionCake")}</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {select("cakeType", t("cakeType"), opts("types"))}
          {select("shape", t("shape"), opts("shapes"))}
          <div><Label htmlFor="cc-size">{t("size")}</Label><Input id="cc-size" name="size" maxLength={120} placeholder={t("sizePlaceholder")} /></div>
          <div><Label htmlFor="cc-weight">{t("weight")}</Label><Input id="cc-weight" name="weightKg" type="number" min={0.5} max={100} step={0.5} inputMode="decimal" /></div>
          <div><Label htmlFor="cc-portions">{t("portions")}</Label><Input id="cc-portions" name="portions" type="number" min={1} max={1000} inputMode="numeric" /></div>
          {select("flavor", t("flavor"), opts("flavors"))}
          {select("filling", t("filling"), opts("fillings"))}
          {select("creamType", t("cream"), opts("creams"))}
          <div><Label htmlFor="cc-deco">{t("decoration")}</Label><Input id="cc-deco" name="decorationStyle" maxLength={200} placeholder={t("decorationPlaceholder")} /></div>
          <div><Label htmlFor="cc-colors">{t("colors")}</Label><Input id="cc-colors" name="mainColors" maxLength={120} placeholder={t("colorsPlaceholder")} /></div>
          <div className="sm:col-span-2"><Label htmlFor="cc-text">{t("inscription")}</Label><Input id="cc-text" name="inscription" maxLength={200} placeholder={t("inscriptionPlaceholder")} /></div>
          {select("eventType", t("event"), opts("events"))}
        </div>
      </Card>

      <Card className="space-y-4 p-6 sm:p-8">
        <h2 className="font-display text-3xl font-semibold">{t("sectionImages")}</h2>
        <p className="text-muted">{t("imagesText")}</p>
        <ImageUploader bucket="custom-cake-references" max={6} maxBytes={MAX_REFERENCE_BYTES} accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={setImages} />
      </Card>

      <Card className="space-y-6 p-6 sm:p-8">
        <h2 className="font-display text-3xl font-semibold">{t("sectionWhen")}</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="cc-date">{t("date")}</Label>
            <Input id="cc-date" name="date" type="date" min={minDate} required aria-invalid={!!errors.date} />
            <p className="mt-1 text-xs text-muted">{t("leadTime", { hours: minLeadHours })}</p>
            <FieldError>{errors.date}</FieldError>
          </div>
          <div>
            <Label htmlFor="cc-time">{t("time")}</Label>
            <Input id="cc-time" name="time" type="time" min="08:00" max="22:00" step={1800} required aria-invalid={!!errors.time} />
            <FieldError>{errors.time}</FieldError>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {([{ v: "pickup", icon: Store, label: t("pickup") }, { v: "delivery", icon: Truck, label: t("delivery") }] as const).map((o) => (
            <button key={o.v} type="button" disabled={o.v === "delivery" && !deliveryEnabled} onClick={() => setFulfillment(o.v)} aria-pressed={fulfillment === o.v} className={cn("flex items-center gap-3 rounded-2xl border-2 p-4 text-left font-semibold disabled:opacity-40", fulfillment === o.v ? "border-burgundy-600 bg-burgundy-50" : "border-border")}>
              <o.icon className="size-5 text-gold-600" aria-hidden /> {o.label}
            </button>
          ))}
        </div>
        {fulfillment === "delivery" && (
          <div className="grid gap-5 sm:grid-cols-2">
            {zones.length > 0 && (
              <div>
                <Label htmlFor="cc-zone">{t("zone")}</Label>
                <select id="cc-zone" name="zoneId" className="h-12 w-full rounded-xl border border-border bg-white px-4">
                  {zones.map((z) => <option key={z.id} value={z.id}>{tr(z.name, locale)}</option>)}
                </select>
              </div>
            )}
            <div><Label htmlFor="cc-addr">{t("address")}</Label><Input id="cc-addr" name="address" maxLength={300} aria-invalid={!!errors.address} /><FieldError>{errors.address}</FieldError></div>
            <div className="sm:col-span-2"><Label htmlFor="cc-dir">{t("directions")}</Label><Input id="cc-dir" name="directions" maxLength={500} /></div>
          </div>
        )}
        <div><Label htmlFor="cc-notes">{t("instructions")}</Label><Textarea id="cc-notes" name="instructions" maxLength={3000} /></div>
      </Card>

      <Card className="space-y-5 p-6 sm:p-8">
        <h2 className="font-display text-3xl font-semibold">{t("sectionContact")}</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <div><Label htmlFor="cc-name">{t("name")}</Label><Input id="cc-name" name="customerName" defaultValue={prefill.name} required autoComplete="name" aria-invalid={!!errors.customerName} /><FieldError>{errors.customerName}</FieldError></div>
          <div><Label htmlFor="cc-phone">{t("phone")}</Label><Input id="cc-phone" name="customerPhone" type="tel" defaultValue={prefill.phone} required placeholder="+998 90 123 45 67" autoComplete="tel" aria-invalid={!!errors.customerPhone} /><FieldError>{errors.customerPhone}</FieldError></div>
        </div>
        <p className="flex gap-3 rounded-2xl bg-gold-50 p-4 text-sm text-gold-900"><Info className="mt-0.5 size-5 shrink-0" aria-hidden />{notice}</p>
        <Button type="submit" size="lg" loading={pending}>{t("submit")}</Button>
      </Card>
    </form>
  );
}
