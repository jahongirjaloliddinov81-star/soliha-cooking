import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { PageHeader } from "@/features/admin/bits";
import { PasswordInput, ResetPasswordButton } from "@/features/admin/staff";
import { ActionForm, AdminCard, Toggle } from "@/features/admin/ui";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatPhone } from "@/lib/utils";
import { createStaff, updateStaff } from "@/server/actions/admin/settings";
import { fmtDateTime, staffPage } from "@/server/admin/page";

const ROLES = ["super_admin", "admin", "order_manager", "kitchen", "delivery"] as const;

export default async function AdminStaffPage({ params }: PageProps<"/[locale]/admin/staff">) {
  const { locale, business, t, user } = await staffPage(params, "staff.manage", "/admin/staff");
  const isSuper = user.roles.includes("super_admin");
  const grantable = ROLES.filter((r) => isSuper || !["super_admin", "admin"].includes(r));
  // Staff list + login names via the service role, only after the capability check above.
  const admin = createAdminClient();
  const { data: members } = await admin.from("staff_members").select("*").eq("business_id", business.id).order("created_at");
  const users = await Promise.all((members ?? []).map((m) => admin.auth.admin.getUserById(m.user_id).then((r) => r.data.user)));
  const loginOf = (uid: string) => {
    const email = users.find((u) => u?.id === uid)?.email ?? "";
    return email.endsWith("@staff.soliha.local") ? email.split("@")[0] : email;
  };
  const lastSeen = (uid: string) => users.find((u) => u?.id === uid)?.last_sign_in_at ?? null;

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("staff")} subtitle={t("staffHint")} />
      <AdminCard title={t("addWorker")}>
        <ActionForm action={createStaff} success={t("workerCreated")} resetOnSuccess className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="full_name">{t("fullName")} *</Label><Input id="full_name" name="full_name" required minLength={2} maxLength={120} /></div>
          <div>
            <Label htmlFor="role">{t("role")} *</Label>
            <select id="role" name="role" required defaultValue="order_manager" className="h-11 w-full rounded-xl border border-border bg-white px-3 text-sm">
              {grantable.map((r) => <option key={r} value={r}>{t(`role_${r}` as never)}</option>)}
            </select>
          </div>
          <div><Label htmlFor="username">{t("login")} *</Label><Input id="username" name="username" required pattern="[a-z0-9._\-]{3,32}" placeholder="kassir1" autoComplete="off" className="lowercase" /><p className="mt-1 text-xs text-muted">{t("loginHint")}</p></div>
          <div><Label htmlFor="password">{t("password")} *</Label><PasswordInput id="password" name="password" /><p className="mt-1 text-xs text-muted">{t("passwordHint")}</p></div>
          <div><Label htmlFor="phone">{t("phone")}</Label><Input id="phone" name="phone" type="tel" placeholder="+998 90 123 45 67" /></div>
          <div className="flex items-end"><Button type="submit">{t("createWorker")}</Button></div>
          <ul className="space-y-1 text-xs text-muted sm:col-span-2">
            {ROLES.map((r) => <li key={r}><b>{t(`role_${r}` as never)}</b> — {t(`roleDesc_${r}` as never)}</li>)}
          </ul>
        </ActionForm>
      </AdminCard>

      <AdminCard title={`${t("team")} · ${members?.length ?? 0}`}>
        <ul className="space-y-3">
          {members?.map((m) => {
            const editable = isSuper || !["super_admin", "admin"].includes(m.role);
            const login = loginOf(m.user_id);
            const self = m.user_id === user.id;
            return (
              <li key={m.id} className="rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{m.display_name ?? "—"} {self && <span className="text-xs text-muted">({t("you")})</span>} <span className="ml-2 rounded-full bg-ivory px-2 py-0.5 text-xs">{t(`role_${m.role}` as never)}</span>{!m.is_active && <span className="ml-2 text-xs font-semibold text-burgundy-700">{t("deactivated")}</span>}</p>
                  <p className="text-xs text-muted">{t("login")}: <b className="font-mono">{login}</b> · {t("lastSignIn")}: {fmtDateTime(lastSeen(m.user_id), locale)}</p>
                </div>
                {m.phone && <p className="text-sm text-muted">{formatPhone(m.phone)}</p>}
                {editable && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm text-burgundy-700">{t("edit")}</summary>
                    <ActionForm action={updateStaff.bind(null, m.id)} success={t("saved")} className="mt-3 grid gap-3 sm:grid-cols-3">
                      <div><Label htmlFor={`dn-${m.id}`}>{t("fullName")}</Label><Input id={`dn-${m.id}`} name="display_name" defaultValue={m.display_name ?? ""} /></div>
                      <div><Label htmlFor={`ph-${m.id}`}>{t("phone")}</Label><Input id={`ph-${m.id}`} name="phone" defaultValue={m.phone ?? ""} /></div>
                      <div>
                        <Label htmlFor={`ro-${m.id}`}>{t("role")}</Label>
                        <select id={`ro-${m.id}`} name="role" defaultValue={m.role} disabled={self} className="h-11 w-full rounded-xl border border-border bg-white px-3 text-sm">
                          {grantable.map((r) => <option key={r} value={r}>{t(`role_${r}` as never)}</option>)}
                        </select>
                        {self && <input type="hidden" name="role" value={m.role} />}
                      </div>
                      {self ? <input type="hidden" name="is_active" value="on" /> : <Toggle name="is_active" label={t("active")} hint={t("deactivateHint")} defaultChecked={m.is_active} />}
                      <div className="flex items-end"><Button type="submit" size="sm">{t("save")}</Button></div>
                    </ActionForm>
                    {!self && <div className="mt-3"><ResetPasswordButton memberId={m.id} username={login} /></div>}
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </AdminCard>
    </div>
  );
}
