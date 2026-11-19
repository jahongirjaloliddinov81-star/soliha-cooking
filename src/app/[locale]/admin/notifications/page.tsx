import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { PageHeader, Table, Td } from "@/features/admin/bits";
import { ProcessOutboxButton, TelegramPanel, TestMessageButton } from "@/features/admin/telegram-panel";
import { ActionButton, ActionForm, AdminCard, Toggle } from "@/features/admin/ui";
import { publicEnv } from "@/config/env";
import { serverEnv } from "@/config/server-env";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";
import { TelegramLinkButton } from "@/features/telegram/link-button";
import { createGroupLink, deleteTelegramChat, sendTelegramBroadcast, retryOutboxItem, saveTelegramChat, saveTemplate, setNotificationToggles } from "@/server/actions/admin/settings";
import { createMyTelegramLink } from "@/server/actions/telegram";
import { fmtDateTime, staffPage } from "@/server/admin/page";
import { DEFAULT_TEMPLATES } from "@/server/notify/telegram";

const TEMPLATE_EVENTS = Object.keys(DEFAULT_TEMPLATES);
// Events a chat can subscribe to (kitchen tickets use a fixed, privacy-safe format)
const EVENTS = [...TEMPLATE_EVENTS, "kitchen.order"];

export default async function AdminNotificationsPage({ params }: PageProps<"/[locale]/admin/notifications">) {
  const { locale, db, business, t } = await staffPage(params, "notifications.manage", "/admin/notifications");
  const s = business.settings;
  const [chats, templates, outbox] = await Promise.all([
    db.from("telegram_admin_chats").select("*").eq("business_id", business.id).order("created_at"),
    db.from("notification_templates").select("*").eq("business_id", business.id).eq("channel", "telegram").eq("locale", "uz"),
    db.from("notification_outbox").select("id, event, channel, recipient, status, attempts, last_error, created_at, sent_at").eq("business_id", business.id).order("created_at", { ascending: false }).limit(40),
  ]);
  const staffIds = (chats.data ?? []).map((c) => c.staff_user_id).filter(Boolean) as string[];
  const { data: staffRows } = staffIds.length
    ? await db.from("staff_members").select("user_id, display_name").eq("business_id", business.id).in("user_id", staffIds)
    : { data: [] as { user_id: string; display_name: string | null }[] };
  const staffNames = new Map((staffRows ?? []).map((r) => [r.user_id, r.display_name ?? "—"]));
  const { count: subscribers } = await createAdminClient()
    .from("telegram_accounts")
    .select("id", { count: "exact", head: true })
    .eq("business_id", business.id)
    .eq("notify_marketing", true)
    .is("blocked_at", null)
    .not("user_id", "is", null);
  const smsConfigured = !!serverEnv.smsProvider && !!serverEnv.smsApiKey;

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("notifications")} subtitle={t("notificationsHint")} />
      <AdminCard title={t("channels")}>
        <ActionForm action={setNotificationToggles} success={t("saved")} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle name="telegram_notifications_enabled" label={t("telegramNotifications")} defaultChecked={s.telegram_notifications_enabled} />
            <Toggle name="sms_notifications_enabled" label={t("smsNotifications")} hint={smsConfigured ? t("smsConfigured") : t("smsNotConfigured")} defaultChecked={s.sms_notifications_enabled} />
          </div>
          <Button type="submit" size="sm">{t("save")}</Button>
        </ActionForm>
      </AdminCard>

      <AdminCard title="Telegram">
        <TelegramPanel configured={!!serverEnv.telegramBotToken && !!serverEnv.telegramWebhookSecret} expectedUrl={`${publicEnv.siteUrl}/api/telegram/webhook`} />
      </AdminCard>

      <AdminCard title={t("telegramChats")}>
        <div className="mb-6 rounded-xl bg-ivory p-4">
          <div className="flex flex-wrap gap-3">
            <TelegramLinkButton action={createMyTelegramLink} label={t("connectMyTelegram")} size="sm" />
            <TelegramLinkButton action={createGroupLink} label={t("connectGroup")} size="sm" variant="outline" />
          </div>
          <p className="mt-3 text-xs text-muted">{t("connectHint")}</p>
        </div>
        <ul className="space-y-3">
          {chats.data?.map((c) => {
            const staff = staffNames.get(c.staff_user_id ?? "");
            return (
              <li key={c.id} className="rounded-xl border border-border p-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                  {Number(c.chat_id) < 0 ? t("chatGroup") : t("chatPerson")}
                  {staff && <> · {t("staffLinked", { name: staff })}</>}
                </p>
                <ActionForm action={saveTelegramChat.bind(null, c.id)} success={t("saved")} className="space-y-3">
                  <div><Label htmlFor={`cl-${c.id}`}>{t("label")}</Label><Input id={`cl-${c.id}`} name="label" defaultValue={c.label ?? ""} /></div>
                  <fieldset className="flex flex-wrap gap-2">
                    <legend className="mb-1 text-xs font-semibold text-muted">{t("events")}</legend>
                    {EVENTS.map((e) => <label key={e} className="flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs"><input type="checkbox" name="events" value={e} defaultChecked={(c.events as string[]).includes(e)} />{t(`ev_${e.replace(".", "_")}` as never)}</label>)}
                  </fieldset>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Toggle name="can_change_status" label={t("canChangeStatus")} hint={t("canChangeStatusHint")} defaultChecked={c.can_change_status} />
                    <Toggle name="is_active" label={t("active")} defaultChecked={c.is_active} />
                  </div>
                  <div className="flex flex-wrap gap-2"><Button type="submit" size="sm">{t("save")}</Button></div>
                </ActionForm>
                <div className="mt-2 flex gap-2">
                  <TestMessageButton id={c.id} />
                  <ActionButton size="sm" variant="ghost" className="text-burgundy-700" action={deleteTelegramChat.bind(null, c.id)} confirm={t("confirmDelete")} success={t("deleted")}>{t("delete")}</ActionButton>
                </div>
              </li>
            );
          })}
        </ul>
      </AdminCard>

      <AdminCard title={t("broadcastTitle")}>
        <p className="mb-4 text-sm text-muted">{t("broadcastHint", { count: subscribers ?? 0 })}</p>
        <ActionForm action={sendTelegramBroadcast} success={t("broadcastQueued")} resetOnSuccess confirm={t("broadcastConfirm", { count: subscribers ?? 0 })} className="space-y-3">
          <div><Label htmlFor="bc-uz">{t("broadcastTextUz")}</Label><textarea id="bc-uz" name="text_uz" rows={4} required minLength={5} maxLength={1500} className="w-full rounded-xl border border-border p-3 text-sm" /></div>
          <div><Label htmlFor="bc-ru">{t("broadcastTextRu")}</Label><textarea id="bc-ru" name="text_ru" rows={4} maxLength={1500} className="w-full rounded-xl border border-border p-3 text-sm" /></div>
          <div><Label htmlFor="bc-link">{t("linkUrl")}</Label><Input id="bc-link" name="link" placeholder="/menu" /><p className="mt-1 text-xs text-muted">{t("linkUrlHint")}</p></div>
          <Button type="submit" size="sm" disabled={!subscribers}>{t("broadcastSend")}</Button>
        </ActionForm>
      </AdminCard>

      <AdminCard title={t("templates")}>
        <p className="mb-4 text-xs text-muted">{t("templatesHint")}</p>
        <div className="space-y-3">
          {TEMPLATE_EVENTS.map((e) => {
            const custom = templates.data?.find((x) => x.event === e);
            return (
              <details key={e} className="rounded-xl border border-border">
                <summary className="cursor-pointer p-3 text-sm font-semibold">{t(`ev_${e.replace(".", "_")}` as never)} {custom && <span className="ml-2 text-xs font-normal text-gold-700">({t("customized")})</span>}</summary>
                <ActionForm action={saveTemplate.bind(null, e)} success={t("saved")} className="space-y-2 border-t border-border p-3">
                  <textarea name="body" rows={8} defaultValue={custom?.body ?? DEFAULT_TEMPLATES[e]} maxLength={4000} aria-label={t("templates")} className="w-full rounded-xl border border-border p-3 font-mono text-xs" />
                  <input type="hidden" name="is_active" value="on" />
                  <div className="flex gap-2"><Button type="submit" size="sm">{t("save")}</Button></div>
                </ActionForm>
              </details>
            );
          })}
        </div>
      </AdminCard>

      <AdminCard title={t("outbox")} actions={<ProcessOutboxButton />}>
        <Table head={[t("created"), t("event"), t("channel"), t("status"), t("attempts"), ""]} empty={!outbox.data?.length} emptyText={t("noData")}>
          {outbox.data?.map((o) => (
            <tr key={o.id}>
              <Td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(o.created_at, locale)}</Td>
              <Td className="text-xs">{o.event}</Td>
              <Td className="text-xs">{o.channel}</Td>
              <Td className={cn("text-xs font-semibold", o.status === "failed" && "text-burgundy-700", o.status === "sent" && "text-success")}>{o.status}{o.last_error && <span className="block max-w-xs truncate font-normal text-muted" title={o.last_error}>{o.last_error}</span>}</Td>
              <Td className="tabular-nums text-xs">{o.attempts}</Td>
              <Td>{o.status === "failed" && <ActionButton size="sm" variant="ghost" action={retryOutboxItem.bind(null, o.id)} success={t("saved")}>{t("retry")}</ActionButton>}</Td>
            </tr>
          ))}
        </Table>
      </AdminCard>
    </div>
  );
}
