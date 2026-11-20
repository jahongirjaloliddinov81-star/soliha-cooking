"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Banknote, Check, CreditCard, Gift, LocateFixed, MapPin, Store, Truck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, FieldError, Input, Label, Textarea } from "@/components/ui/primitives";
import { cart, useCart } from "@/features/cart/cart-store";
import { Link, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { cn, normalizeUzPhone } from "@/lib/utils";
import { placeOrderAction, quoteCheckout, type CheckoutInput, type Quote } from "@/server/actions/checkout";

type Zone = { id: string; name: I18nText; description: I18nText | null; fee: number; min_order_amount: number | null; free_delivery_threshold: number | null; eta_minutes: number };
type Address = { id: string; label: string | null; address_line: string; district: string | null; directions: string | null; latitude: number | null; longitude: number | null; is_default: boolean };
type Hours = Partial<Record<string, { open?: string; close?: string; closed?: boolean }>>;

export type CheckoutConfig = {
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  payments: { cash: boolean; card_on_delivery: boolean; online: boolean };
  zones: Zone[];
  hours: Hours;
  minOrder: number;
  prefill: { name: string; phone: string; email: string };
  addresses: Address[];
  orderingEnabled: boolean;
};

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

function tashkentNow() {
  // Business time zone is Asia/Tashkent (UTC+5, no DST)
  return new Date(Date.now() + 5 * 3600e3);
}

function slotsFor(dateStr: string, hours: Hours) {
  const d = new Date(`${dateStr}T00:00:00+05:00`);
  const key = DAY_KEYS[new Date(d.getTime() + 5 * 3600e3).getUTCDay()];
  const h = hours[key];
  if (h?.closed) return [];
  const [oh, om] = (h?.open ?? "09:00").split(":").map(Number);
  const [ch, cm] = (h?.close ?? "21:00").split(":").map(Number);
  const start = oh * 60 + om + 60; // first slot 1h after opening
  const end = (ch === 0 && cm === 0 ? 24 * 60 : ch * 60 + cm) - 30;
  const now = tashkentNow();
  const today = now.toISOString().slice(0, 10) === dateStr;
  const nowMin = now.getUTCHours() * 60 + now.getUTCMinutes() + 90; // at least 1.5h ahead
  const out: string[] = [];
  for (let m = start; m <= end; m += 30) {
    if (today && m < nowMin) continue;
    out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return out;
}

export function CheckoutWizard({ config }: { config: CheckoutConfig }) {
  const t = useTranslations("checkout");
  const te = useTranslations("errors");
  const tv = useTranslations("validation");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const state = useCart();
  const [step, setStep] = useState(1);
  const [pending, start] = useTransition();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [usePoints, setUsePoints] = useState(false);

  const defaultAddress = config.addresses.find((a) => a.is_default) ?? config.addresses[0];
  const [f, setF] = useState({
    name: config.prefill.name,
    phone: config.prefill.phone,
    email: config.prefill.email,
    fulfillment: (config.pickupEnabled ? "pickup" : "delivery") as "pickup" | "delivery",
    zoneId: config.zones[0]?.id ?? "",
    address: defaultAddress?.address_line ?? "",
    district: defaultAddress?.district ?? "",
    directions: defaultAddress?.directions ?? "",
    latitude: defaultAddress?.latitude ?? null as number | null,
    longitude: defaultAddress?.longitude ?? null as number | null,
    when: "asap" as "asap" | "later",
    date: tashkentNow().toISOString().slice(0, 10),
    time: "",
    payment: (config.payments.cash ? "cash" : config.payments.card_on_delivery ? "card_on_delivery" : "online") as "cash" | "card_on_delivery" | "online",
  });
  const [bounds] = useState(() => ({ min: tashkentNow().toISOString().slice(0, 10), max: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) }));
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const slots = useMemo(() => slotsFor(f.date, config.hours), [f.date, config.hours]);
  const time = slots.includes(f.time) ? f.time : (slots[0] ?? "");

  const deliveryAvailable = config.deliveryEnabled && config.zones.length > 0;
  const zone = config.zones.find((z) => z.id === f.zoneId);

  function input(): CheckoutInput {
    return {
      items: state.items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity, note: i.note })),
      name: f.name,
      phone: f.phone,
      email: f.email,
      fulfillment: f.fulfillment,
      zoneId: f.fulfillment === "delivery" ? f.zoneId : "",
      address: f.fulfillment === "delivery" ? f.address : undefined,
      district: f.fulfillment === "delivery" ? f.district : undefined,
      directions: f.fulfillment === "delivery" ? f.directions : undefined,
      latitude: f.fulfillment === "delivery" ? f.latitude : null,
      longitude: f.fulfillment === "delivery" ? f.longitude : null,
      scheduledFor: f.when === "later" && time ? `${f.date}T${time}:00+05:00` : "",
      payment: f.payment,
      discountCode: state.discountCode || undefined,
      note: state.note || undefined,
      usePoints,
    };
  }

  /** Re-price with or without bonus points (the server decides how many may be used). */
  function togglePoints(on: boolean) {
    setUsePoints(on);
    start(async () => {
      const r = await quoteCheckout({ ...input(), usePoints: on });
      if (r.ok) setQuote(r.data);
    });
  }

  function validate(s: number) {
    const e: Record<string, string> = {};
    if (s === 1) {
      if (f.name.trim().length < 2) e.name = tv("minLength", { min: 2 });
      if (!normalizeUzPhone(f.phone)) e.phone = tv("phone");
      if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) e.email = tv("email");
    }
    if (s === 3) {
      if (f.fulfillment === "delivery") {
        if (!f.zoneId) e.zoneId = tv("required");
        if (f.address.trim().length < 3) e.address = tv("required");
      }
      if (f.when === "later" && !time) e.time = t("noSlots");
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function next() {
    if (!validate(step)) return;
    if (step === 4) {
      start(async () => {
        const r = await quoteCheckout(input());
        if (!r.ok) {
          setErrors(r.fields ?? {});
          toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
          return;
        }
        setQuote(r.data);
        setStep(5);
      });
      return;
    }
    setStep((s) => Math.min(5, s + 1));
  }

  function submit() {
    start(async () => {
      const r = await placeOrderAction(input());
      if (!r.ok) {
        toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
        if (r.fields) setErrors(r.fields);
        return;
      }
      cart.clear();
      router.push(`/order/${r.data.token}?new=1`);
    });
  }

  function locate() {
    if (!navigator.geolocation) return toast.error(t("geoUnsupported"));
    navigator.geolocation.getCurrentPosition(
      (p) => {
        set("latitude", Number(p.coords.latitude.toFixed(6)));
        set("longitude", Number(p.coords.longitude.toFixed(6)));
        toast.success(t("geoSaved"));
      },
      () => toast.error(t("geoDenied")),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  if (!state.items.length) {
    return (
      <Card className="mx-auto max-w-lg p-10 text-center">
        <p className="font-display text-3xl font-semibold">{t("emptyCart")}</p>
        <Link href="/menu" className={`${buttonClasses("primary", "md")} mt-6`}>{t("toMenu")}</Link>
      </Card>
    );
  }
  if (!config.orderingEnabled || (!config.pickupEnabled && !deliveryAvailable)) {
    return <Card className="mx-auto max-w-lg p-10 text-center"><p className="font-display text-2xl font-semibold">{te("ORDERING_DISABLED")}</p></Card>;
  }

  const steps = [t("stepInfo"), t("stepMethod"), f.fulfillment === "delivery" ? t("stepDelivery") : t("stepPickup"), t("stepPayment"), t("stepConfirm")];

  return (
    <div className="mx-auto max-w-3xl">
      <ol className="mb-10 grid grid-cols-5 gap-2" aria-label={t("progress")}>
        {steps.map((s, i) => (
          <li key={s} className="flex flex-col items-center gap-2 text-center">
            <span className={cn("inline-flex size-9 items-center justify-center rounded-full border-2 text-sm font-bold transition-colors", i + 1 < step ? "border-success bg-success text-white" : i + 1 === step ? "border-burgundy-600 bg-burgundy-600 text-white" : "border-border bg-white text-muted")} aria-current={i + 1 === step ? "step" : undefined}>
              {i + 1 < step ? <Check className="size-4" aria-hidden /> : i + 1}
            </span>
            <span className={cn("hidden text-xs font-semibold sm:block", i + 1 === step ? "text-chocolate-900" : "text-muted")}>{s}</span>
          </li>
        ))}
      </ol>

      <Card className="p-6 sm:p-8">
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25 }}>
            <h2 className="mb-6 font-display text-3xl font-semibold">{steps[step - 1]}</h2>

            {step === 1 && (
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="ck-name">{t("fullName")}</Label>
                  <Input id="ck-name" value={f.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" aria-invalid={!!errors.name} />
                  <FieldError>{errors.name}</FieldError>
                </div>
                <div>
                  <Label htmlFor="ck-phone">{t("phone")}</Label>
                  <Input id="ck-phone" type="tel" inputMode="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+998 90 123 45 67" autoComplete="tel" aria-invalid={!!errors.phone} />
                  <FieldError>{errors.phone}</FieldError>
                </div>
                <div>
                  <Label htmlFor="ck-email">{t("emailOptional")}</Label>
                  <Input id="ck-email" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" aria-invalid={!!errors.email} />
                  <FieldError>{errors.email}</FieldError>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  { v: "pickup" as const, icon: Store, title: t("pickup"), text: t("pickupText"), on: config.pickupEnabled },
                  { v: "delivery" as const, icon: Truck, title: t("delivery"), text: deliveryAvailable ? t("deliveryText") : t("deliveryUnavailable"), on: deliveryAvailable },
                ].map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    disabled={!o.on}
                    onClick={() => set("fulfillment", o.v)}
                    aria-pressed={f.fulfillment === o.v}
                    className={cn("rounded-2xl border-2 p-5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50", f.fulfillment === o.v ? "border-burgundy-600 bg-burgundy-50" : "border-border hover:border-gold-500")}
                  >
                    <o.icon className="size-7 text-gold-600" aria-hidden />
                    <p className="mt-3 font-semibold">{o.title}</p>
                    <p className="mt-1 text-sm text-muted">{o.text}</p>
                  </button>
                ))}
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                {f.fulfillment === "delivery" && (
                  <>
                    {config.addresses.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {config.addresses.map((a) => (
                          <button key={a.id} type="button" onClick={() => setF((p) => ({ ...p, address: a.address_line, district: a.district ?? "", directions: a.directions ?? "", latitude: a.latitude, longitude: a.longitude }))} className="rounded-pill border border-border px-3 py-1.5 text-sm hover:border-gold-500">
                            <MapPin className="mr-1 inline size-3.5" aria-hidden />{a.label || a.address_line}
                          </button>
                        ))}
                      </div>
                    )}
                    <div>
                      <Label htmlFor="ck-zone">{t("zone")}</Label>
                      <select id="ck-zone" value={f.zoneId} onChange={(e) => set("zoneId", e.target.value)} className="h-12 w-full rounded-xl border border-border bg-white px-4" aria-invalid={!!errors.zoneId}>
                        {config.zones.map((z) => (
                          <option key={z.id} value={z.id}>{tr(z.name, locale)} — {formatMoney(z.fee, locale)}</option>
                        ))}
                      </select>
                      {zone && (
                        <p className="mt-1.5 text-sm text-muted">
                          {t("zoneInfo", { minutes: zone.eta_minutes })}
                          {zone.free_delivery_threshold != null && ` · ${t("freeFrom", { amount: formatMoney(zone.free_delivery_threshold, locale) })}`}
                          {zone.min_order_amount != null && ` · ${t("minOrder", { amount: formatMoney(zone.min_order_amount, locale) })}`}
                        </p>
                      )}
                      <FieldError>{errors.zoneId}</FieldError>
                    </div>
                    <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
                      <div>
                        <Label htmlFor="ck-addr">{t("address")}</Label>
                        <Input id="ck-addr" value={f.address} onChange={(e) => set("address", e.target.value)} autoComplete="street-address" aria-invalid={!!errors.address} />
                        <FieldError>{errors.address}</FieldError>
                      </div>
                      <div>
                        <Label htmlFor="ck-district">{t("district")}</Label>
                        <Input id="ck-district" value={f.district} onChange={(e) => set("district", e.target.value)} />
                      </div>
                    </div>
                    <div>
                      <Label htmlFor="ck-dir">{t("directions")}</Label>
                      <Textarea id="ck-dir" value={f.directions} onChange={(e) => set("directions", e.target.value)} className="min-h-20" maxLength={500} />
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <Button type="button" variant="outline" onClick={locate}><LocateFixed className="size-4" aria-hidden /> {t("useLocation")}</Button>
                      {f.latitude != null && (
                        <a href={`https://www.google.com/maps?q=${f.latitude},${f.longitude}`} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-burgundy-600 hover:underline">
                          {t("locationSaved")} ↗
                        </a>
                      )}
                    </div>
                  </>
                )}
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">{f.fulfillment === "delivery" ? t("deliveryTime") : t("pickupTime")}</legend>
                  <div className="flex flex-wrap gap-2">
                    {(["asap", "later"] as const).map((w) => (
                      <button key={w} type="button" aria-pressed={f.when === w} onClick={() => set("when", w)} className={cn("rounded-pill border px-4 py-2 text-sm font-semibold", f.when === w ? "border-burgundy-600 bg-burgundy-50 text-burgundy-700" : "border-border")}>
                        {w === "asap" ? t("asap") : t("chooseTime")}
                      </button>
                    ))}
                  </div>
                  {f.when === "later" && (
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="ck-date">{t("date")}</Label>
                        <Input id="ck-date" type="date" value={f.date} min={bounds.min} max={bounds.max} onChange={(e) => set("date", e.target.value)} />
                      </div>
                      <div>
                        <Label htmlFor="ck-time">{t("time")}</Label>
                        <select id="ck-time" value={time} onChange={(e) => set("time", e.target.value)} className="h-12 w-full rounded-xl border border-border bg-white px-4" aria-invalid={!!errors.time}>
                          {slots.length === 0 && <option value="">{t("noSlots")}</option>}
                          {slots.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <FieldError>{errors.time}</FieldError>
                      </div>
                    </div>
                  )}
                </fieldset>
              </div>
            )}

            {step === 4 && (
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  { v: "cash" as const, icon: Banknote, title: t("cash"), text: t("cashText"), on: config.payments.cash },
                  { v: "card_on_delivery" as const, icon: CreditCard, title: t("card"), text: t("cardText"), on: config.payments.card_on_delivery },
                  // Online payment is shown only when a real provider is integrated and enabled in settings.
                  ...(config.payments.online ? [{ v: "online" as const, icon: CreditCard, title: t("online"), text: t("onlineText"), on: true }] : []),
                ].filter((o) => o.on).map((o) => (
                  <button key={o.v} type="button" onClick={() => set("payment", o.v)} aria-pressed={f.payment === o.v} className={cn("rounded-2xl border-2 p-5 text-left transition-all", f.payment === o.v ? "border-burgundy-600 bg-burgundy-50" : "border-border hover:border-gold-500")}>
                    <o.icon className="size-7 text-gold-600" aria-hidden />
                    <p className="mt-3 font-semibold">{o.title}</p>
                    <p className="mt-1 text-sm text-muted">{o.text}</p>
                  </button>
                ))}
              </div>
            )}

            {step === 5 && quote && (
              <div className="space-y-6">
                <ul className="divide-y divide-border rounded-2xl border border-border">
                  {quote.lines.map((l, i) => (
                    <li key={i} className="flex justify-between gap-4 p-4 text-sm">
                      <span>
                        <span className="font-semibold">{tr(l.name, locale)}</span>
                        {l.variant && <span className="text-muted"> · {tr(l.variant, locale)}</span>}
                        <span className="text-muted"> × {l.quantity}</span>
                      </span>
                      <span className="font-semibold">{formatMoney(l.line_total, locale)}</span>
                    </li>
                  ))}
                </ul>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between"><dt>{t("subtotal")}</dt><dd>{formatMoney(quote.subtotal, locale)}</dd></div>
                  {quote.discount_amount > 0 && <div className="flex justify-between text-success"><dt>{t("discount")}</dt><dd>−{formatMoney(quote.discount_amount, locale)}</dd></div>}
                  {!!quote.loyalty_discount && <div className="flex justify-between text-success"><dt>{t("pointsUsed", { points: quote.loyalty?.points ?? 0 })}</dt><dd>−{formatMoney(quote.loyalty_discount, locale)}</dd></div>}
                  {f.fulfillment === "delivery" && <div className="flex justify-between"><dt>{t("deliveryFee")}</dt><dd>{quote.delivery_fee === 0 ? t("free") : formatMoney(quote.delivery_fee, locale)}</dd></div>}
                  {quote.tax_amount > 0 && <div className="flex justify-between"><dt>{t("tax")}</dt><dd>{formatMoney(quote.tax_amount, locale)}</dd></div>}
                  <div className="flex justify-between border-t border-border pt-3 font-display text-2xl font-semibold"><dt>{t("total")}</dt><dd>{formatMoney(quote.total, locale)}</dd></div>
                </dl>
                {quote.loyalty?.enabled && (
                  <div className="rounded-2xl border-2 border-gold-300 bg-gold-50 p-4 text-sm">
                    <p className="flex items-center gap-2 font-semibold"><Gift className="size-5 text-gold-700" aria-hidden /> {t("pointsBalance", { points: quote.loyalty.balance })}</p>
                    {quote.loyalty.points > 0 ? (
                      <label className="mt-3 flex cursor-pointer items-center gap-3">
                        <input type="checkbox" className="size-5 accent-[var(--color-gold-600)]" checked={usePoints} disabled={pending} onChange={(e) => togglePoints(e.target.checked)} />
                        <span>{t("usePoints", { points: quote.loyalty.points, amount: formatMoney(quote.loyalty.amount, locale) })}</span>
                      </label>
                    ) : (
                      <p className="mt-1 text-muted">{t("pointsMin", { points: quote.loyalty.min_redeem ?? 0 })}</p>
                    )}
                    {!!quote.loyalty.earn_percent && <p className="mt-2 text-xs text-muted">{t("pointsEarnHint", { percent: Number(quote.loyalty.earn_percent) })}</p>}
                  </div>
                )}
                <div className="grid gap-3 rounded-2xl bg-cream p-4 text-sm sm:grid-cols-2">
                  <p><span className="text-muted">{t("customer")}:</span> {f.name}, {f.phone}</p>
                  <p><span className="text-muted">{t("method")}:</span> {f.fulfillment === "delivery" ? t("delivery") : t("pickup")}</p>
                  {f.fulfillment === "delivery" && <p className="sm:col-span-2"><span className="text-muted">{t("address")}:</span> {[f.address, f.district].filter(Boolean).join(", ")}</p>}
                  <p><span className="text-muted">{t("paymentMethod")}:</span> {f.payment === "cash" ? t("cash") : f.payment === "card_on_delivery" ? t("card") : t("online")}</p>
                  <p><span className="text-muted">{t("expected")}:</span> {new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { timeZone: "Asia/Tashkent", dateStyle: "medium", timeStyle: "short" }).format(new Date(quote.estimated_ready_at))}</p>
                </div>
                <p className="text-xs text-muted">{t("confirmNote")}</p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="mt-8 flex flex-wrap justify-between gap-3 border-t border-border pt-6">
          {step > 1 ? (
            <Button type="button" variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={pending}>{t("back")}</Button>
          ) : (
            <Link href="/cart" className={buttonClasses("ghost", "md")}>{t("backToCart")}</Link>
          )}
          {step < 5 ? (
            <Button type="button" onClick={next} loading={pending}>{step === 4 ? t("review") : t("next")}</Button>
          ) : (
            <Button type="button" size="lg" onClick={submit} loading={pending}>{t("placeOrder")}</Button>
          )}
        </div>
      </Card>
    </div>
  );
}
