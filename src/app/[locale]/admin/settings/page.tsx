import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { PageHeader } from "@/features/admin/bits";
import { ImageField } from "@/features/admin/image-field";
import { ActionButton, ActionForm, AdminCard, I18nField, Toggle } from "@/features/admin/ui";
import { purgeDemoData, saveSettings } from "@/server/actions/admin/settings";
import { staffPage } from "@/server/admin/page";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export default async function AdminSettingsPage({ params }: PageProps<"/[locale]/admin/settings">) {
  const { db, business, t, user } = await staffPage(params, "settings.manage", "/admin/settings");
  const s = business.settings;
  const isSuper = user.roles.includes("super_admin");
  const demoCounts = await Promise.all(
    (["products", "orders", "reviews", "gallery_images", "custom_cake_requests", "reservations"] as const).map(async (tb) => {
      const { count } = await db.from(tb).select("id", { count: "exact", head: true }).eq("business_id", business.id).eq("is_demo", true);
      return count ?? 0;
    }),
  );
  const demoTotal = demoCounts.reduce((a, b) => a + b, 0);
  const field = (name: string, label: string, props: Record<string, unknown> = {}) => (
    <div><Label htmlFor={name}>{label}</Label><Input id={name} name={name} {...props} /></div>
  );

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={t("settings")} subtitle={t("settingsHint")} />
      <ActionForm action={saveSettings} success={t("saved")} className="space-y-6">
        <AdminCard title={t("businessInfo")}>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {field("business_name", t("businessName"), { defaultValue: business.name, disabled: !isSuper, maxLength: 120 })}
              {field("established_year", t("establishedYear"), { type: "number", defaultValue: s.established_year ?? "" })}
            </div>
            <ImageField name="logo_url" bucket="brand" asUrl value={s.logo_url} label={t("logo")} />
            <I18nField name="tagline" label={t("tagline")} value={s.tagline} maxLength={120} />
            <I18nField name="address" label={t("address")} value={s.address} maxLength={300} />
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label htmlFor="phones">{t("phones")}</Label><textarea id="phones" name="phones" rows={2} defaultValue={s.phones.join("\n")} className="w-full rounded-xl border border-border p-3 text-sm" /><p className="mt-1 text-xs text-muted">{t("phonesHint")}</p></div>
              {field("email", "Email", { type: "email", defaultValue: s.email ?? "" })}
              {field("instagram_url", "Instagram URL", { type: "url", defaultValue: s.instagram_url ?? "" })}
              {field("telegram_channel_url", t("telegramChannel"), { type: "url", defaultValue: s.telegram_channel_url ?? "" })}
              {field("telegram_admin_username", t("telegramAdmin"), { defaultValue: s.telegram_admin_username ?? "", placeholder: "soliha_admin" })}
              {field("map_url", t("mapUrl"), { type: "url", defaultValue: s.map_url ?? "" })}
              {field("latitude", t("latitude"), { inputMode: "decimal", defaultValue: s.latitude ?? "" })}
              {field("longitude", t("longitude"), { inputMode: "decimal", defaultValue: s.longitude ?? "" })}
            </div>
          </div>
        </AdminCard>

        <AdminCard title={t("workingHours")}>
          <div className="grid gap-2 sm:grid-cols-2">
            {DAYS.map((d) => (
              <div key={d} className="flex items-center gap-2 text-sm">
                <span className="w-12 font-semibold">{t(`day_${d}` as never)}</span>
                <input type="time" name={`wh_${d}_open`} defaultValue={s.working_hours[d]?.open ?? ""} aria-label={`${t(`day_${d}` as never)} ${t("opens")}`} className="h-9 rounded-lg border border-border px-2" />
                <input type="time" name={`wh_${d}_close`} defaultValue={s.working_hours[d]?.close ?? ""} aria-label={`${t(`day_${d}` as never)} ${t("closes")}`} className="h-9 rounded-lg border border-border px-2" />
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" name={`wh_${d}_closed`} defaultChecked={!!s.working_hours[d]?.closed} />{t("closed")}</label>
              </div>
            ))}
          </div>
        </AdminCard>

        <AdminCard title={t("paymentsAndTax")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle name="payment_cash_enabled" label={t("pm_cash")} defaultChecked={s.payment_cash_enabled} />
            <Toggle name="payment_card_on_delivery_enabled" label={t("pm_card_on_delivery")} defaultChecked={s.payment_card_on_delivery_enabled} />
          </div>
          <p className="mt-2 text-xs text-muted">{t("onlinePaymentNote")}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {field("tax_rate_percent", t("taxRate"), { type: "number", step: "0.01", min: 0, max: 100, defaultValue: s.tax_rate_percent })}
            <Toggle name="prices_include_tax" label={t("pricesIncludeTax")} defaultChecked={s.prices_include_tax} />
          </div>
        </AdminCard>

        <AdminCard title={t("reservationSettings")}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle name="reservations_enabled" label={t("reservationsEnabled")} defaultChecked={s.reservations_enabled} />
            <Toggle name="table_selection_enabled" label={t("tableSelection")} defaultChecked={s.table_selection_enabled} />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="reservation_slot_minutes">{t("slotMinutes")}</Label>
              <select id="reservation_slot_minutes" name="reservation_slot_minutes" defaultValue={s.reservation_slot_minutes} className="h-11 w-full rounded-xl border border-border bg-white px-3 text-sm">
                {[15, 30, 60].map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            {field("reservation_default_duration_minutes", t("durationMin"), { type: "number", defaultValue: s.reservation_default_duration_minutes })}
            {field("reservation_max_guests", t("maxGuests"), { type: "number", defaultValue: s.reservation_max_guests })}
          </div>
        </AdminCard>

        <AdminCard title={t("cakesAndKitchen")}>
          <Toggle name="custom_cakes_enabled" label={t("customCakesEnabled")} defaultChecked={s.custom_cakes_enabled} />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {field("custom_cake_min_lead_hours", t("leadHours"), { type: "number", defaultValue: s.custom_cake_min_lead_hours })}
            {field("kitchen_urgent_minutes", t("urgentMinutes"), { type: "number", defaultValue: s.kitchen_urgent_minutes })}
          </div>
        </AdminCard>

        <AdminCard title={t("analytics")}>
          {field("google_analytics_id", "Google Analytics ID", { defaultValue: s.google_analytics_id ?? "", placeholder: "G-XXXXXXXXXX", pattern: "G-[A-Z0-9]{4,20}" })}
          <p className="mt-1 text-xs text-muted">{t("analyticsHint")}</p>
        </AdminCard>

        <div className="sticky bottom-4 flex justify-end"><Button type="submit" size="lg">{t("saveSettings")}</Button></div>
      </ActionForm>

      <AdminCard title={t("demoData")}>
        <p className="text-sm text-muted">{demoTotal ? t("demoDataHint", { n: demoTotal }) : t("noDemoData")}</p>
        {demoTotal > 0 && (
          <ActionButton variant="danger" className="mt-3" action={purgeDemoData} confirm={t("confirmPurge")} success={t("demoRemoved")}>{t("removeDemo")}</ActionButton>
        )}
      </AdminCard>
    </div>
  );
}
