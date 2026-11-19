/** Telegram identity: server-only storage, one Telegram per profile, customer notifications through the outbox. */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, asService, asUser, BIZ, createDb, expectError } from "./helpers";

const A = "00000000-0000-4000-8000-0000000000e1";
const B = "00000000-0000-4000-8000-0000000000e2";
let db: PGlite;

beforeAll(async () => {
  db = await createDb();
  await addUser(db, A, "Customer A");
  await addUser(db, B, "Customer B");
  await db.query(`update public.business_settings set telegram_notifications_enabled = true where business_id = $1`, [BIZ]);
}, 120_000);

const link = (tg: number, user: string) =>
  asService(db)((tx) => tx.query(`select public.link_telegram_account($1, $2, $2, $3, 'ali', 'Ali', 'ru')`, [BIZ, tg, user]));

describe("telegram accounts", () => {
  for (const table of ["telegram_accounts", "telegram_link_tokens"]) {
    it(`${table}: visitors and signed-in users cannot read or write`, async () => {
      await expectError(asUser(db)(null, (tx) => tx.query(`select * from public.${table}`)), /permission denied/);
      await expectError(asUser(db)(A, (tx) => tx.query(`select * from public.${table}`)), /permission denied/);
      await expectError(asUser(db)(A, (tx) => tx.query(`delete from public.${table}`)), /permission denied/);
    });
  }

  it("customers cannot call the link function themselves", async () => {
    await expectError(asUser(db)(A, (tx) => tx.query(`select public.link_telegram_account($1, 1, 1, $2)`, [BIZ, A])), /permission denied/);
  });

  it("a profile has one Telegram and a Telegram one profile", async () => {
    await link(5001, A);
    await link(5002, A); // A moves to another Telegram
    await link(5001, B); // the first Telegram now belongs to B
    const r = await asService(db)((tx) =>
      tx.query<{ tg_user_id: string; user_id: string | null }>(`select tg_user_id, user_id from public.telegram_accounts order by tg_user_id`),
    );
    expect(r.rows.map((x) => [Number(x.tg_user_id), x.user_id])).toEqual([[5001, B], [5002, A]]);
  });

  it("an in-app notification is copied to the customer's linked Telegram (once)", async () => {
    await asService(db)((tx) => tx.query(`select private.notify_user($1, $2, 'order.confirmed', $3::jsonb, '/order/x', '{}'::jsonb)`, [
      BIZ, A, { title: { uz: "Tasdiqlandi", ru: "Подтверждён" }, body: { uz: "OK", ru: "OK" } },
    ]));
    const r = await asService(db)((tx) =>
      tx.query<{ recipient: string; payload: { entity: string; locale: string } }>(`select recipient, payload from public.notification_outbox where event = 'order.confirmed'`),
    );
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].recipient).toBe("5002");
    expect(r.rows[0].payload.entity).toBe("customer");
    expect(r.rows[0].payload.locale).toBe("ru");
  });

  it("no Telegram copy when the customer switched order notifications off", async () => {
    await db.query(`update public.telegram_accounts set notify_orders = false where user_id = $1`, [B]);
    await asService(db)((tx) => tx.query(`select private.notify_user($1, $2, 'order.ready', $3::jsonb, null, null)`, [BIZ, B, { title: { uz: "Tayyor" } }]));
    const r = await db.query<{ n: number }>(`select count(*)::int n from public.notification_outbox where event = 'order.ready'`);
    expect(r.rows[0].n).toBe(0);
    const inApp = await db.query<{ n: number }>(`select count(*)::int n from public.notifications where user_id = $1 and event = 'order.ready'`, [B]);
    expect(inApp.rows[0].n).toBe(1);
  });
});
