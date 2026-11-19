/** Kitchen tickets and courier cards are queued to the right Telegram chats only. */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, asService, asUser, BIZ, createDb } from "./helpers";

const OWNER = "00000000-0000-4000-8000-0000000000f1";
const COURIER = "00000000-0000-4000-8000-0000000000f2";
const COURIER2 = "00000000-0000-4000-8000-0000000000f3";
let db: PGlite;
let orderId = "";

beforeAll(async () => {
  db = await createDb();
  for (const [id, n] of [[OWNER, "Owner"], [COURIER, "Courier One"], [COURIER2, "Courier Two"]]) await addUser(db, id, n);
  await db.query(`insert into public.staff_members (business_id, user_id, role) values ($1,$2,'super_admin'),($1,$3,'delivery'),($1,$4,'delivery')`, [BIZ, OWNER, COURIER, COURIER2]);
  await db.query(
    `update public.business_settings set delivery_enabled = true, telegram_notifications_enabled = true,
       working_hours = '{"mon":{"open":"00:00","close":"23:59"},"tue":{"open":"00:00","close":"23:59"},"wed":{"open":"00:00","close":"23:59"},"thu":{"open":"00:00","close":"23:59"},"fri":{"open":"00:00","close":"23:59"},"sat":{"open":"00:00","close":"23:59"},"sun":{"open":"00:00","close":"23:59"}}'
     where business_id = $1`, [BIZ]);
  await db.query(`insert into public.telegram_admin_chats (business_id, chat_id, label, events) values ($1, -100500, 'Kitchen group', '{kitchen.order}'), ($1, 700, 'Owner', '{order.received}')`, [BIZ]);
  const p = await db.query<{ id: string }>(`insert into public.products (business_id, slug, name, price) values ($1, 'napoleon', '{"uz":"Napoleon"}', 100000) returning id`, [BIZ]);
  const z = await db.query<{ id: string }>(`insert into public.delivery_zones (business_id, name, fee, eta_minutes) values ($1, '{"uz":"Markaz"}', 10000, 30) returning id`, [BIZ]);
  const r = await asService(db)((tx) => tx.query<{ r: { order_id: string } }>(`select public.place_order($1::jsonb) r`, [{
    business_id: BIZ, locale: "uz", fulfillment: "delivery", payment_method: "cash", delivery_zone_id: z.rows[0].id,
    customer: { name: "Malika Karimova", phone: "+998901234567" }, address_line: "Navoiy ko'chasi 5",
    items: [{ product_id: p.rows[0].id, quantity: 1 }],
  }]));
  orderId = r.rows[0].r.order_id;
  // Couriers' linked Telegram accounts
  await asService(db)((tx) => tx.query(`select public.link_telegram_account($1, 9001, 9001, $2), public.link_telegram_account($1, 9002, 9002, $3)`, [BIZ, COURIER, COURIER2]));
}, 120_000);

const outbox = (event: string) =>
  db.query<{ recipient: string; payload: { entity: string } }>(`select recipient, payload from public.notification_outbox where event = $1 order by created_at`, [event]);

describe("kitchen and courier Telegram", () => {
  it("a confirmed order goes to kitchen chats only, as a kitchen ticket", async () => {
    await asUser(db)(OWNER, (tx) => tx.query(`select public.set_order_status($1, 'confirmed')`, [orderId]));
    const r = await outbox("kitchen.order");
    expect(r.rows.map((x) => x.recipient)).toEqual(["-100500"]);
    expect(r.rows[0].payload.entity).toBe("kitchen");
  });

  it("assigning a courier sends the card to that courier only; re-assigning notifies the new courier", async () => {
    await asUser(db)(OWNER, (tx) => tx.query(`insert into public.delivery_assignments (order_id, courier_id) values ($1, $2)`, [orderId, COURIER]));
    let r = await outbox("delivery.assigned");
    expect(r.rows.map((x) => x.recipient)).toEqual(["9001"]);
    await asUser(db)(OWNER, (tx) => tx.query(`update public.delivery_assignments set courier_id = $2, assigned_at = now() + interval '1 second' where order_id = $1`, [orderId, COURIER2]));
    r = await outbox("delivery.assigned");
    expect(r.rows.map((x) => x.recipient)).toEqual(["9001", "9002"]);
  });

  it("the kitchen ticket projection holds no phone, address or money", async () => {
    const cols = await db.query<{ column_name: string }>(`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'kitchen_tickets'`);
    const names = cols.rows.map((c) => c.column_name);
    for (const banned of ["customer_phone", "address_line", "total", "latitude"]) expect(names).not.toContain(banned);
  });
});
