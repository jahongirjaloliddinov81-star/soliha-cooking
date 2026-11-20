import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { PageHeader, Table, Td } from "@/features/admin/bits";
import { ActionForm, AdminCard, I18nField, Toggle } from "@/features/admin/ui";
import type { I18nText } from "@/lib/i18n/text";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";
import { adjustLoyalty, saveLoyaltySettings } from "@/server/actions/admin/loyalty";
import { fmtDateTime, staffPage } from "@/server/admin/page";

type Settings = { enabled: boolean; earn_percent: number; point_value_uzs: number; min_redeem_points: number; max_redeem_percent: number; birthday_bonus: number; expire_after_days: number | null; rules_note: I18nText | null };
type Row = { id: string; user_id: string; kind: string; points: number; note: string | null; created_at: string; order_id: string | null };

export default async function AdminLoyaltyPage({ params }: PageProps<"/[locale]/admin/loyalty">) {
  const { locale, db, business, t } = await staffPage(params, "settings.manage", "/admin/loyalty");
  const [{ data: s }, { data: ledger }] = await Promise.all([
    db.from("loyalty_settings").select("*").eq("business_id", business.id).maybeSingle(),
    db.from("loyalty_ledger").select("id, user_id, kind, points, note, created_at, order_id").eq("business_id", business.id).order("created_at", { ascending: false }).limit(60),
  ]);
  const st = (s ?? {}) as Settings;
  const rows = (ledger ?? []) as Row[];
  // Names for the ledger (profiles are not readable by staff through RLS)
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const { data: people } = ids.length ? await createAdminClient().from("profiles").select("id, full_name, phone").in("id", ids) : { data: [] };
  const who = new Map((people ?? []).map((p) => [p.id as string, `${p.full_name ?? "—"}${p.phone ? ` · ${p.phone}` : ""}`]));

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("loyalty")} subtitle={t("loyaltyHint")} />
      <AdminCard title={t("loyaltyRules")}>
        <ActionForm action={saveLoyaltySettings} success={t("saved")} className="space-y-4">
          <Toggle name="enabled" label={t("loyaltyEnabled")} defaultChecked={st.enabled} />
          <p className={cn("rounded-xl p-3 text-sm", st.enabled ? "bg-success/10 text-success" : "bg-amber-50 text-amber-800")}>{st.enabled ? t("loyaltyOn") : t("loyaltyOff")}</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div><Label htmlFor="ly-earn">{t("earnPercent")}</Label><Input id="ly-earn" name="earn_percent" inputMode="decimal" defaultValue={String(st.earn_percent ?? 3)} required /><p className="mt-1 text-xs text-muted">{t("earnPercentHint")}</p></div>
            <div><Label htmlFor="ly-val">{t("pointValue")}</Label><Input id="ly-val" name="point_value_uzs" type="number" min={1} max={1000} defaultValue={st.point_value_uzs ?? 1} required /><p className="mt-1 text-xs text-muted">{t("pointValueHint")}</p></div>
            <div><Label htmlFor="ly-min">{t("minRedeem")}</Label><Input id="ly-min" name="min_redeem_points" type="number" min={0} defaultValue={st.min_redeem_points ?? 10000} required /></div>
            <div><Label htmlFor="ly-max">{t("maxRedeem")}</Label><Input id="ly-max" name="max_redeem_percent" type="number" min={0} max={100} defaultValue={st.max_redeem_percent ?? 30} required /><p className="mt-1 text-xs text-muted">{t("maxRedeemHint")}</p></div>
            <div><Label htmlFor="ly-bd">{t("birthdayBonus")}</Label><Input id="ly-bd" name="birthday_bonus" type="number" min={0} defaultValue={st.birthday_bonus ?? 0} /><p className="mt-1 text-xs text-muted">{t("birthdayBonusHint")}</p></div>
            <div><Label htmlFor="ly-exp">{t("expireDays")}</Label><Input id="ly-exp" name="expire_after_days" type="number" min={30} max={3650} defaultValue={st.expire_after_days ?? ""} /><p className="mt-1 text-xs text-muted">{t("expireDaysHint")}</p></div>
          </div>
          <I18nField name="rules_note" label={t("rulesNote")} value={st.rules_note} multiline maxLength={1000} />
          <Button type="submit">{t("save")}</Button>
        </ActionForm>
      </AdminCard>

      <AdminCard title={t("adjustPoints")}>
        <ActionForm action={adjustLoyalty} success={t("saved")} resetOnSuccess className="grid gap-3 sm:grid-cols-[1fr_10rem_1.5fr_auto] sm:items-end">
          <div><Label htmlFor="ad-ph">{t("phone")}</Label><Input id="ad-ph" name="phone" type="tel" placeholder="+998 90 123 45 67" required /></div>
          <div><Label htmlFor="ad-pt">{t("points")}</Label><Input id="ad-pt" name="points" type="number" placeholder="5000 / -5000" required /></div>
          <div><Label htmlFor="ad-nt">{t("reason")}</Label><Input id="ad-nt" name="note" minLength={3} maxLength={300} required /></div>
          <Button type="submit">{t("apply")}</Button>
        </ActionForm>
      </AdminCard>

      <AdminCard title={t("loyaltyHistory")}>
        <Table head={[t("date"), t("customer"), t("event"), t("points")]} empty={!rows.length} emptyText={t("nothingYet")}>
          {rows.map((r) => (
            <tr key={r.id}>
              <Td className="whitespace-nowrap text-xs">{fmtDateTime(r.created_at, locale)}</Td>
              <Td className="text-sm">{who.get(r.user_id) ?? "—"}</Td>
              <Td className="text-sm">{t(`lk_${r.kind as "earn" | "redeem" | "refund" | "reverse" | "birthday" | "adjust" | "expire"}`)}{r.note ? ` · ${r.note}` : ""}</Td>
              <Td className={cn("font-semibold", r.points > 0 ? "text-success" : "text-chocolate-500")}>{r.points > 0 ? "+" : ""}{r.points}</Td>
            </tr>
          ))}
        </Table>
      </AdminCard>
    </div>
  );
}
