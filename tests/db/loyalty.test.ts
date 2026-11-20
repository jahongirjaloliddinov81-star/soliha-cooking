/** Loyalty: off by default, earn on completion, redeem at checkout, refund on cancel, staff-only adjustments. */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, asService, asUser, BIZ, createDb, expectError } from "./helpers";

const OWNER = "00000000-0000-4000-8000-0000000000e1";
const ALI = "00000000-0000-4000-8000-0000000000e2";
const VALI = "00000000-0000-4000-8000-0000000000e3";
let db: PGlite;
let productId = "";

const order = (user: string, opts: { usePoints?: boolean; qty?: number } = {}) =>
  asService(db)((tx) =>
    tx.query<{ r: { order_id: string; total: number; loyalty_points_used?: number } }>(`select public.place_order_with_points($1::jsonb) r`, [{
      business_id: BIZ, user_id: user, locale: "uz", fulfillment: "pickup", payment_method: "cash",
      customer: { name: "Ali Valiyev", phone: user === ALI ? "+998901110001" : "+998901110002" },
      items: [{ product_id: productId, quantity: opts.qty ?? 1 }], use_points: opts.usePoints ?? false,
    }]),
  ).then((r) => r.rows[0].r);

const complete = async (id: string) => {
  for (const s of ["confirmed", "preparing", "ready", "picked_up"]) {
    await asUser(db)(OWNER, (tx) => tx.query(`select public.set_order_status($1, $2::public.order_status)`, [id, s]));
  }
};
const balance = async (user: string) =>
  (await db.query<{ b: number }>(`select private.loyalty_balance($1, $2) b`, [BIZ, user])).rows[0].b;

beforeAll(async () => {
  db = await createDb();
  for (const [id, n] of [[OWNER, "Owner"], [ALI, "Ali"], [VALI, "Vali"]]) await addUser(db, id, n);
  await db.query(`insert into public.staff_members (business_id, user_id, role) values ($1, $2, 'super_admin')`, [BIZ, OWNER]);
  await db.query(`insert into public.loyalty_settings (business_id) values ($1) on conflict do nothing`, [BIZ]);
  const p = await db.query<{ id: string }>(`insert into public.products (business_id, slug, name, price) values ($1, 'medovik', '{"uz":"Medovik"}', 100000) returning id`, [BIZ]);
  productId = p.rows[0].id;
}, 120_000);

describe("loyalty programme", () => {
  it("is off by default: completed orders earn nothing", async () => {
    const o = await order(ALI);
    await complete(o.order_id);
    expect(await balance(ALI)).toBe(0);
  });

  it("when enabled, a completed order earns earn_percent of the goods value", async () => {
    await asUser(db)(OWNER, (tx) => tx.query(`update public.loyalty_settings set enabled = true, earn_percent = 5, min_redeem_points = 1000, max_redeem_percent = 50 where business_id = $1`, [BIZ]));
    const o = await order(ALI, { qty: 2 }); // 200 000
    await complete(o.order_id);
    expect(await balance(ALI)).toBe(10000);
    // the same completion can't earn twice
    await asUser(db)(OWNER, (tx) => tx.query(`select public.set_order_status($1, 'picked_up')`, [o.order_id])).catch(() => undefined);
    expect(await balance(ALI)).toBe(10000);
  });

  it("redeems up to max_redeem_percent of the order and lowers the total", async () => {
    const o = await order(ALI, { usePoints: true }); // goods 100 000, cap 50 % = 50 000, balance 10 000
    expect(o.loyalty_points_used).toBe(10000);
    expect(o.total).toBe(90000);
    const row = await db.query<{ total: number; discount_amount: number; loyalty_discount: number }>(`select total, discount_amount, loyalty_discount from public.orders where id = $1`, [o.order_id]);
    expect(row.rows[0]).toMatchObject({ total: 90000, discount_amount: 10000, loyalty_discount: 10000 });
    expect(await balance(ALI)).toBe(0);

    // cancelling gives the points back
    await asUser(db)(OWNER, (tx) => tx.query(`select public.set_order_status($1, 'cancelled', 'test')`, [o.order_id]));
    expect(await balance(ALI)).toBe(10000);
  });

  it("does not redeem below the minimum balance", async () => {
    await asUser(db)(OWNER, (tx) => tx.query(`update public.loyalty_settings set min_redeem_points = 50000 where business_id = $1`, [BIZ]));
    const o = await order(ALI, { usePoints: true });
    expect(o.total).toBe(100000);
    expect(await balance(ALI)).toBe(10000);
  });

  it("customers see only their own ledger and cannot write to it", async () => {
    const mine = await asUser(db)(ALI, (tx) => tx.query(`select * from public.loyalty_ledger`));
    expect(mine.rows.length).toBeGreaterThan(0);
    const other = await asUser(db)(VALI, (tx) => tx.query(`select * from public.loyalty_ledger`));
    expect(other.rows).toHaveLength(0);
    await expectError(asUser(db)(ALI, (tx) => tx.query(`insert into public.loyalty_ledger (business_id, user_id, kind, points) values ($1, $2, 'adjust', 99999)`, [BIZ, ALI])));
    await expectError(asUser(db)(ALI, (tx) => tx.query(`select public.adjust_loyalty($1, $2, 5000, 'gift')`, [BIZ, ALI])), /FORBIDDEN/);
    await asUser(db)(ALI, (tx) => tx.query(`update public.loyalty_settings set earn_percent = 50 where business_id = $1`, [BIZ]));
    const st = await db.query<{ earn_percent: string }>(`select earn_percent from public.loyalty_settings where business_id = $1`, [BIZ]);
    expect(Number(st.rows[0].earn_percent)).toBe(5);
  });

  it("staff can adjust with a reason, never below zero", async () => {
    const r = await asUser(db)(OWNER, (tx) => tx.query<{ b: number }>(`select public.adjust_loyalty($1, $2, 2500, 'Shikoyat uchun sovg''a') b`, [BIZ, VALI]));
    expect(r.rows[0].b).toBe(2500);
    await expectError(asUser(db)(OWNER, (tx) => tx.query(`select public.adjust_loyalty($1, $2, -9999, 'xato')`, [BIZ, VALI])), /VALIDATION/);
  });

  it("birthday bonus is given once a year", async () => {
    await asUser(db)(OWNER, (tx) => tx.query(`update public.loyalty_settings set birthday_bonus = 7000 where business_id = $1`, [BIZ]));
    await db.query(`update public.profiles set birth_date = ((now() at time zone 'Asia/Tashkent')::date - interval '25 years')::date, onboarded_at = now() where id = $1`, [VALI]);
    await asService(db)((tx) => tx.query(`select public.loyalty_daily($1)`, [BIZ]));
    await asService(db)((tx) => tx.query(`select public.loyalty_daily($1)`, [BIZ]));
    expect(await balance(VALI)).toBe(2500 + 7000);
  });
});
