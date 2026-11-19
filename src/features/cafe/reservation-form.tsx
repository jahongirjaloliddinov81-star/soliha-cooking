"use client";

import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, FieldError, Input, Label, Textarea } from "@/components/ui/primitives";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { availableTables, createReservationAction } from "@/server/actions/cafe";

type Hours = Partial<Record<string, { open?: string; close?: string; closed?: boolean }>>;
const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

function slots(date: string, hours: Hours, step: number, duration: number) {
  if (!date) return [];
  const dow = DAY_KEYS[new Date(`${date}T12:00:00+05:00`).getUTCDay()];
  const h = hours[dow];
  if (h?.closed) return [];
  const [oh, om] = (h?.open ?? "09:00").split(":").map(Number);
  const [ch, cm] = (h?.close ?? "22:00").split(":").map(Number);
  const close = ch === 0 && cm === 0 ? 24 * 60 : ch * 60 + cm;
  const now = new Date(Date.now() + 5 * 3600e3);
  const isToday = now.toISOString().slice(0, 10) === date;
  const nowMin = now.getUTCHours() * 60 + now.getUTCMinutes() + 45;
  const out: string[] = [];
  for (let m = oh * 60 + om; m + duration <= close; m += step) {
    if (isToday && m < nowMin) continue;
    out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return out;
}

export function ReservationForm({
  hours,
  slotMinutes,
  durationMinutes,
  maxGuests,
  tableSelection,
  prefill,
}: {
  hours: Hours;
  slotMinutes: number;
  durationMinutes: number;
  maxGuests: number;
  tableSelection: boolean;
  prefill: { name: string; phone: string };
}) {
  const t = useTranslations("reservation");
  const te = useTranslations("errors");
  const tv = useTranslations("validation");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [bounds] = useState(() => ({ today: new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10), max: new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10) }));
  const today = bounds.today;
  const [date, setDate] = useState(today);
  const [picked, setTime] = useState("");
  const [guests, setGuests] = useState(2);
  const [tableId, setTableId] = useState("");
  const [tables, setTables] = useState<{ id: string; label: string; capacity: number; area: string | null }[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const list = useMemo(() => slots(date, hours, slotMinutes, durationMinutes), [date, hours, slotMinutes, durationMinutes]);
  const time = list.includes(picked) ? picked : (list[0] ?? "");
  useEffect(() => {
    if (!tableSelection || !time) return;
    let live = true;
    availableTables(date, time, guests).then((r) => {
      if (!live) return;
      setTables(r);
      if (!r.some((x) => x.id === tableId)) setTableId("");
    });
    return () => {
      live = false;
    };
  }, [tableSelection, date, time, guests, tableId]);

  function submit(form: FormData) {
    const v = Object.fromEntries(form) as Record<string, string>;
    const e: Record<string, string> = {};
    if ((v.customerName ?? "").trim().length < 2) e.customerName = tv("minLength", { min: 2 });
    if (!v.customerPhone) e.customerPhone = tv("phone");
    if (!time) e.time = t("noSlots");
    setErrors(e);
    if (Object.keys(e).length) return;
    start(async () => {
      const r = await createReservationAction({ customerName: v.customerName, customerPhone: v.customerPhone, guests, date, time, tableId, specialRequests: v.specialRequests });
      if (!r.ok) {
        if (r.fields?.customerPhone) setErrors({ customerPhone: tv("phone") });
        toast.error(te(r.error === "GENERIC" ? "generic" : r.error));
        return;
      }
      router.push(`/reservation/${r.data.token}?new=1`);
    });
  }

  return (
    <Card className="p-6 sm:p-8">
      <form action={submit} className="space-y-6" noValidate>
        <div className="grid gap-5 sm:grid-cols-3">
          <div>
            <Label htmlFor="rs-date">{t("date")}</Label>
            <Input id="rs-date" type="date" value={date} min={today} max={bounds.max} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="rs-time">{t("time")}</Label>
            <select id="rs-time" value={time} onChange={(e) => setTime(e.target.value)} className="h-12 w-full rounded-xl border border-border bg-white px-4" aria-invalid={!!errors.time}>
              {list.length === 0 && <option value="">{t("noSlots")}</option>}
              {list.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <FieldError>{errors.time}</FieldError>
          </div>
          <div>
            <span className="mb-1.5 block text-sm font-semibold text-chocolate-800">{t("guests")}</span>
            <div className="inline-flex h-12 items-center rounded-xl border border-border bg-white">
              <button type="button" onClick={() => setGuests((g) => Math.max(1, g - 1))} className="inline-flex size-11 items-center justify-center" aria-label="−"><Minus className="size-4" aria-hidden /></button>
              <span className="w-10 text-center font-semibold" aria-live="polite">{guests}</span>
              <button type="button" onClick={() => setGuests((g) => Math.min(maxGuests, g + 1))} className="inline-flex size-11 items-center justify-center" aria-label="+"><Plus className="size-4" aria-hidden /></button>
            </div>
          </div>
        </div>

        {tableSelection && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">{t("table")}</legend>
            {tables.length === 0 ? <p className="text-sm text-muted">{t("noTables")}</p> : (
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={!tableId} onClick={() => setTableId("")} className={cn("rounded-xl border px-4 py-2 text-sm font-semibold", !tableId ? "border-burgundy-600 bg-burgundy-50" : "border-border")}>{t("anyTable")}</button>
                {tables.map((x) => (
                  <button key={x.id} type="button" aria-pressed={tableId === x.id} onClick={() => setTableId(x.id)} className={cn("rounded-xl border px-4 py-2 text-left text-sm", tableId === x.id ? "border-burgundy-600 bg-burgundy-50" : "border-border")}>
                    <span className="block font-semibold">{x.label}</span>
                    <span className="text-xs text-muted">{t("seats", { n: x.capacity })}{x.area ? ` · ${x.area}` : ""}</span>
                  </button>
                ))}
              </div>
            )}
          </fieldset>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <div><Label htmlFor="rs-name">{t("name")}</Label><Input id="rs-name" name="customerName" defaultValue={prefill.name} required autoComplete="name" aria-invalid={!!errors.customerName} /><FieldError>{errors.customerName}</FieldError></div>
          <div><Label htmlFor="rs-phone">{t("phone")}</Label><Input id="rs-phone" name="customerPhone" type="tel" defaultValue={prefill.phone} required placeholder="+998 90 123 45 67" autoComplete="tel" aria-invalid={!!errors.customerPhone} /><FieldError>{errors.customerPhone}</FieldError></div>
        </div>
        <div><Label htmlFor="rs-req">{t("requests")}</Label><Textarea id="rs-req" name="specialRequests" maxLength={1000} className="min-h-20" placeholder={t("requestsPlaceholder")} /></div>
        <p className="text-sm text-muted">{t("approvalNote", { minutes: durationMinutes })}</p>
        <Button type="submit" size="lg" loading={pending}>{t("submit")}</Button>
      </form>
    </Card>
  );
}
