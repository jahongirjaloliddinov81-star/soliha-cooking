import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/ui/status-badge";
import { DemoTag, PageHeader, qs } from "@/features/admin/bits";
import { ActionButton, ActionForm, AdminCard, Toggle } from "@/features/admin/ui";
import { LiveRefresh } from "@/features/orders/live-refresh";
import { Link } from "@/i18n/navigation";
import { cn, formatPhone } from "@/lib/utils";
import { deleteTable, rescheduleReservation, saveTable, setReservationStatus } from "@/server/actions/admin/operations";
import { dayRange, fmtDay, fmtTime, one, staffPage, todayTashkent, toLocalInput } from "@/server/admin/page";

const NEXT: Record<string, ("confirmed" | "rejected" | "cancelled" | "arrived" | "completed" | "no_show")[]> = {
  pending: ["confirmed", "rejected"],
  confirmed: ["arrived", "no_show", "cancelled"],
  arrived: ["completed"],
};

const shift = (day: string, n: number) => new Date(new Date(`${day}T12:00:00Z`).getTime() + n * 864e5).toISOString().slice(0, 10);

export default async function AdminReservationsPage({ params, searchParams }: PageProps<"/[locale]/admin/reservations">) {
  const { locale, db, business, t, user } = await staffPage(params, "reservations.manage", "/admin/reservations");
  const sp = await searchParams;
  const trs = await getTranslations("reservationStatus");
  const tab = one(sp.tab) === "tables" ? "tables" : "calendar";
  const view = one(sp.view) === "week" ? "week" : "day";
  const day = /^\d{4}-\d{2}-\d{2}$/.test(one(sp.date)) ? one(sp.date) : todayTashkent();
  const span = view === "week" ? 7 : 1;
  const r = dayRange(day, span);
  const canTables = user.roles.some((x) => x === "admin" || x === "super_admin");

  const [res, tables] = await Promise.all([
    db.from("reservations").select("*").eq("business_id", business.id).gte("starts_at", r.from).lt("starts_at", r.to).order("starts_at"),
    db.from("cafe_tables").select("*").eq("business_id", business.id).order("sort_order"),
  ]);
  const tableLabel = (id: string | null) => tables.data?.find((x) => x.id === id)?.label ?? "—";
  const days = Array.from({ length: span }, (_, i) => shift(day, i));
  const byDay = (d: string) => (res.data ?? []).filter((x) => new Date(new Date(x.starts_at).getTime() + 5 * 3600e3).toISOString().slice(0, 10) === d);
  const link = (o: Record<string, string>) => `/admin/reservations${qs({ view, date: day, ...o })}`;

  return (
    <div className="space-y-6">
      <LiveRefresh intervalMs={30_000} />
      <PageHeader title={t("reservations")} subtitle={t("reservationsHint")} />
      <div className="flex flex-wrap items-center gap-2">
        <Link href={link({ tab: "" })} className={cn("rounded-pill px-4 py-2 text-sm font-semibold", tab === "calendar" ? "bg-chocolate-900 text-white" : "bg-white")}>{t("calendar")}</Link>
        {canTables && <Link href={link({ tab: "tables" })} className={cn("rounded-pill px-4 py-2 text-sm font-semibold", tab === "tables" ? "bg-chocolate-900 text-white" : "bg-white")}>{t("tables")}</Link>}
      </div>

      {tab === "tables" && canTables ? (
        <div className="space-y-4">
          <AdminCard title={t("addTable")}>
            <ActionForm action={saveTable.bind(null, null)} success={t("saved")} resetOnSuccess className="grid items-end gap-3 sm:grid-cols-5">
              <div><Label htmlFor="label">{t("tableLabel")}</Label><Input id="label" name="label" required maxLength={40} /></div>
              <div><Label htmlFor="capacity">{t("capacity")}</Label><Input id="capacity" name="capacity" type="number" min={1} required /></div>
              <div><Label htmlFor="area">{t("area")}</Label><Input id="area" name="area" maxLength={60} /></div>
              <input type="hidden" name="is_active" value="on" />
              <Button type="submit">{t("add")}</Button>
            </ActionForm>
          </AdminCard>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tables.data?.map((tb) => (
              <AdminCard key={tb.id}>
                <ActionForm action={saveTable.bind(null, tb.id)} success={t("saved")} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label htmlFor={`l-${tb.id}`}>{t("tableLabel")}</Label><Input id={`l-${tb.id}`} name="label" defaultValue={tb.label} required /></div>
                    <div><Label htmlFor={`c-${tb.id}`}>{t("capacity")}</Label><Input id={`c-${tb.id}`} name="capacity" type="number" defaultValue={tb.capacity} required /></div>
                    <div><Label htmlFor={`a-${tb.id}`}>{t("area")}</Label><Input id={`a-${tb.id}`} name="area" defaultValue={tb.area ?? ""} /></div>
                    <div><Label htmlFor={`s-${tb.id}`}>{t("sortOrder")}</Label><Input id={`s-${tb.id}`} name="sort_order" type="number" defaultValue={tb.sort_order} /></div>
                  </div>
                  <Toggle name="is_active" label={t("active")} defaultChecked={tb.is_active} />
                  <div className="flex gap-2"><Button type="submit" size="sm">{t("save")}</Button></div>
                </ActionForm>
                <ActionButton size="sm" variant="ghost" className="mt-2 text-burgundy-700" action={deleteTable.bind(null, tb.id)} confirm={t("confirmDelete")} success={t("deleted")}>{t("delete")}</ActionButton>
              </AdminCard>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-white p-3 shadow-soft">
            <Link href={link({ date: shift(day, -span) })} className="rounded-lg px-3 py-2 text-sm hover:bg-ivory" aria-label={t("prev")}>←</Link>
            <form method="get" className="flex items-center gap-2">
              <input type="hidden" name="view" value={view} />
              <input type="date" name="date" defaultValue={day} className="h-10 rounded-xl border border-border px-3 text-sm" aria-label={t("date")} />
              <button className="h-10 rounded-xl bg-chocolate-900 px-3 text-sm font-semibold text-white">{t("go")}</button>
            </form>
            <Link href={link({ date: shift(day, span) })} className="rounded-lg px-3 py-2 text-sm hover:bg-ivory" aria-label={t("next")}>→</Link>
            <Link href={link({ date: todayTashkent() })} className="rounded-lg px-3 py-2 text-sm hover:bg-ivory">{t("today")}</Link>
            <span className="mx-2 h-6 w-px bg-border" />
            <Link href={link({ view: "day" })} className={cn("rounded-lg px-3 py-2 text-sm", view === "day" && "bg-ivory font-semibold")}>{t("dayView")}</Link>
            <Link href={link({ view: "week" })} className={cn("rounded-lg px-3 py-2 text-sm", view === "week" && "bg-ivory font-semibold")}>{t("weekView")}</Link>
          </div>

          <div className={cn("grid gap-4", view === "week" && "lg:grid-cols-2 2xl:grid-cols-3")}>
            {days.map((d) => {
              const list = byDay(d);
              return (
                <AdminCard key={d} title={`${fmtDay(`${d}T12:00:00+05:00`, locale)} · ${list.length}`}>
                  {!list.length ? <p className="text-sm text-muted">{t("noReservations")}</p> : (
                    <ul className="space-y-3">
                      {list.map((x) => (
                        <li key={x.id} className="rounded-xl border border-border p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold tabular-nums">{fmtTime(x.starts_at, locale)}–{fmtTime(x.ends_at, locale)} · {x.customer_name}<DemoTag show={x.is_demo} label={t("demo")} /></p>
                            <StatusBadge status={x.status} label={trs(x.status)} />
                          </div>
                          <p className="text-sm text-muted">
                            {x.reservation_number} · {t("guestsN", { n: x.guests })} · {t("table")}: {tableLabel(x.table_id)} · <a href={`tel:${x.customer_phone}`} className="text-burgundy-700">{formatPhone(x.customer_phone)}</a>
                          </p>
                          {x.special_requests && <p className="mt-1 text-sm">💬 {x.special_requests}</p>}
                          <div className="mt-2 flex flex-wrap gap-2">
                            {(NEXT[x.status] ?? []).map((s, i) => (
                              <ActionButton key={s} size="sm" variant={i === 0 ? "primary" : "outline"} action={setReservationStatus.bind(null, x.id, s)} success={t("saved")}>{trs(s)}</ActionButton>
                            ))}
                          </div>
                          {["pending", "confirmed"].includes(x.status) && (
                            <details className="mt-2">
                              <summary className="cursor-pointer text-sm text-muted">{t("reschedule")}</summary>
                              <ActionForm action={rescheduleReservation.bind(null, x.id)} success={t("saved")} className="mt-2 grid items-end gap-2 sm:grid-cols-4">
                                <div className="sm:col-span-2"><Label htmlFor={`st-${x.id}`}>{t("startsAt")}</Label><Input id={`st-${x.id}`} type="datetime-local" name="starts_at" defaultValue={toLocalInput(x.starts_at)} required /></div>
                                <div><Label htmlFor={`du-${x.id}`}>{t("durationMin")}</Label><Input id={`du-${x.id}`} type="number" name="duration" defaultValue={Math.round((new Date(x.ends_at).getTime() - new Date(x.starts_at).getTime()) / 60000)} /></div>
                                <div><Label htmlFor={`g-${x.id}`}>{t("guests")}</Label><Input id={`g-${x.id}`} type="number" name="guests" defaultValue={x.guests} /></div>
                                <div className="sm:col-span-2">
                                  <Label htmlFor={`tb-${x.id}`}>{t("table")}</Label>
                                  <select id={`tb-${x.id}`} name="table_id" defaultValue={x.table_id ?? ""} className="h-11 w-full rounded-xl border border-border bg-white px-3 text-sm">
                                    <option value="">—</option>
                                    {tables.data?.filter((tb) => tb.is_active).map((tb) => <option key={tb.id} value={tb.id}>{tb.label} ({tb.capacity})</option>)}
                                  </select>
                                </div>
                                <Button type="submit" size="sm">{t("save")}</Button>
                              </ActionForm>
                            </details>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </AdminCard>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
