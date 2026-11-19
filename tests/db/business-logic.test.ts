/**
 * Business-logic tests: checkout pricing, discounts, delivery fees, custom cake
 * workflow, reservations, notifications, kitchen and dashboard statistics.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, asService, asUser, BIZ, createDb, expectError } from "./helpers";

const U = {
  owner: "00000000-0000-4000-8000-0000000000b1",
  kitchen: "00000000-0000-4000-8000-0000000000b2",
  courier: "00000000-0000-4000-8000-0000000000b3",
  customer: "00000000-0000-4000-8000-0000000000b4",
};

let db: PGlite;
let as: ReturnType<typeof asUser>;
let svc: ReturnType<typeof asService>;
let cakeId = "";
let variant1kg = "";
let variant2kg = "";
let teaId = "";
let zoneId = "";

type R = Record<string, unknown>;
async function placeOrder(payload: R) {
  return svc(async (tx) => {
    const r = await tx.query<{ r: R }>(`select public.place_order($1::jsonb) r`, [{ business_id: BIZ, locale: "uz", ...payload }]);
    return r.rows[0].r;
  });
}
const customer = { name: "Ali Valiyev", phone: "+998901112233" };

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  svc = asService(db);
  for (const [k, id] of Object.entries(U)) await addUser(db, id, `${k} Test`);
  await db.query(
    `insert into public.staff_members (business_id, user_id, role) values ($1,$2,'super_admin'),($1,$3,'kitchen'),($1,$4,'delivery')`,
    [BIZ, U.owner, U.kitchen, U.courier],
  );
  const cat = await db.query<{ id: string }>(`select id from public.categories where slug = 'tugilgan-kun-tortlari'`);
  const p = await db.query<{ id: string }>(
    `insert into public.products (business_id, category_id, slug, name, price, prep_time_minutes)
     values ($1, $2, 'shokoladli-tort', '{"uz":"Shokoladli tort","ru":"Шоколадный торт"}', 200000, 120) returning id`,
    [BIZ, cat.rows[0].id],
  );
  cakeId = p.rows[0].id;
  const v = await db.query<{ id: string }>(
    `insert into public.product_variants (product_id, name, weight_grams, price, discount_price, sort_order) values
       ($1, '{"uz":"1 kg"}', 1000, 200000, null, 1), ($1, '{"uz":"2 kg"}', 2000, 380000, 350000, 2) returning id`,
    [cakeId],
  );
  [variant1kg, variant2kg] = v.rows.map((r) => r.id);
  const t = await db.query<{ id: string }>(
    `insert into public.products (business_id, slug, name, price, track_stock, stock_quantity)
     values ($1, 'choy', '{"uz":"Choy","ru":"Чай"}', 10000, true, 5) returning id`,
    [BIZ],
  );
  teaId = t.rows[0].id;
  const z = await db.query<{ id: string }>(
    `insert into public.delivery_zones (business_id, name, fee, min_order_amount, free_delivery_threshold, eta_minutes)
     values ($1, '{"uz":"Uchqo''rg''on markazi"}', 15000, 50000, 500000, 45) returning id`,
    [BIZ],
  );
  zoneId = z.rows[0].id;
  await db.query(
    `update public.business_settings set delivery_enabled = true, telegram_notifications_enabled = true,
       working_hours = '{"mon":{"open":"08:00","close":"23:00"},"tue":{"open":"08:00","close":"23:00"},"wed":{"open":"08:00","close":"23:00"},"thu":{"open":"08:00","close":"23:00"},"fri":{"open":"08:00","close":"23:00"},"sat":{"open":"08:00","close":"23:00"},"sun":{"closed":true}}'
     where business_id = $1`,
    [BIZ],
  );
  await db.query(`insert into public.telegram_admin_chats (business_id, chat_id, label) values ($1, 111222333, 'Owner')`, [BIZ]);
}, 60_000);

describe("place_order (checkout)", () => {
  it("prices items from the database and ignores client prices", async () => {
    const r = await placeOrder({
      customer, fulfillment: "pickup", payment_method: "cash", user_id: U.customer,
      items: [
        { product_id: cakeId, variant_id: variant2kg, quantity: 1, price: 1 }, // client 'price' is ignored
        { product_id: teaId, quantity: 2 },
      ],
    });
    expect(r.total).toBe(350000 + 20000);
    expect(String(r.order_number)).toMatch(/^SC-\d{5}$/);
    const o = await db.query<R>(`select * from public.orders where id = $1`, [r.order_id]);
    expect(o.rows[0].subtotal).toBe(370000);
    expect(o.rows[0].status).toBe("received");
    const stock = await db.query<{ s: number }>(`select stock_quantity s from public.products where id = $1`, [teaId]);
    expect(stock.rows[0].s).toBe(3);
  });

  it("creates history, kitchen ticket, in-app notification and Telegram outbox", async () => {
    const r = await placeOrder({ customer, fulfillment: "pickup", payment_method: "cash", user_id: U.customer,
      items: [{ product_id: cakeId, variant_id: variant1kg, quantity: 1 }] });
    const h = await db.query(`select * from public.order_status_history where order_id = $1`, [r.order_id]);
    expect(h.rows.length).toBe(1);
    const k = await db.query<R>(`select * from public.kitchen_tickets where order_id = $1`, [r.order_id]);
    expect((k.rows[0].items as unknown[]).length).toBe(1);
    const n = await db.query<{ title: R }>(`select title from public.notifications where user_id = $1 order by created_at desc`, [U.customer]);
    expect(n.rows[0].title.uz).toBe("Sizning buyurtmangiz qabul qilindi!");
    expect(n.rows[0].title.ru).toBe("Ваш заказ принят!");
    const ob = await db.query<R>(`select * from public.notification_outbox where dedupe_key like $1`, [`order.received:${r.order_id}:%`]);
    expect(ob.rows.length).toBe(1);
    expect(ob.rows[0].recipient).toBe("111222333");
  });

  it("requires a size when the product has sizes", async () => {
    await expectError(placeOrder({ customer, fulfillment: "pickup", payment_method: "cash",
      items: [{ product_id: cakeId, quantity: 1 }] }), /VARIANT_REQUIRED/);
  });

  it("rejects unavailable products and out-of-stock items", async () => {
    await expectError(placeOrder({ customer, fulfillment: "pickup", payment_method: "cash",
      items: [{ product_id: teaId, quantity: 50 }] }), /OUT_OF_STOCK/);
    await db.query(`update public.products set is_available = false where id = $1`, [teaId]);
    await expectError(placeOrder({ customer, fulfillment: "pickup", payment_method: "cash",
      items: [{ product_id: teaId, quantity: 1 }] }), /ITEM_UNAVAILABLE/);
    await db.query(`update public.products set is_available = true where id = $1`, [teaId]);
  });

  it("applies the zone fee, minimum order and free-delivery threshold", async () => {
    await expectError(placeOrder({ customer, fulfillment: "delivery", payment_method: "cash", delivery_zone_id: zoneId,
      address_line: "Mustaqillik 1", items: [{ product_id: teaId, quantity: 1 }] }), /MIN_ORDER_NOT_REACHED/);
    await expectError(placeOrder({ customer, fulfillment: "delivery", payment_method: "cash",
      address_line: "Mustaqillik 1", items: [{ product_id: cakeId, variant_id: variant1kg, quantity: 1 }] }), /ZONE_REQUIRED/);
    const paid = await placeOrder({ customer, fulfillment: "delivery", payment_method: "cash", delivery_zone_id: zoneId,
      address_line: "Mustaqillik 1", items: [{ product_id: cakeId, variant_id: variant1kg, quantity: 1 }] });
    expect(paid.total).toBe(200000 + 15000);
    const free = await placeOrder({ customer, fulfillment: "delivery", payment_method: "cash", delivery_zone_id: zoneId,
      address_line: "Mustaqillik 1", items: [{ product_id: cakeId, variant_id: variant2kg, quantity: 2 }] });
    expect(free.total).toBe(700000); // above 500 000 threshold → free delivery
  });

  it("validates discount codes (percent, cap, usage limit)", async () => {
    await db.query(`insert into public.discount_codes (business_id, code, type, value, max_discount_amount, max_uses, min_order_amount)
                    values ($1, 'TORT10', 'percent', 10, 30000, 1, 100000)`, [BIZ]);
    await expectError(placeOrder({ customer, fulfillment: "pickup", payment_method: "cash", discount_code: "nope",
      items: [{ product_id: cakeId, variant_id: variant1kg, quantity: 1 }] }), /DISCOUNT_INVALID/);
    const r = await placeOrder({ customer, fulfillment: "pickup", payment_method: "cash", discount_code: "tort10",
      items: [{ product_id: cakeId, variant_id: variant2kg, quantity: 1 }] });
    expect(r.total).toBe(350000 - 30000); // 10% = 35 000, capped at 30 000
    await expectError(placeOrder({ customer, fulfillment: "pickup", payment_method: "cash", discount_code: "TORT10",
      items: [{ product_id: cakeId, variant_id: variant2kg, quantity: 1 }] }), /DISCOUNT_USED_UP/);
  });

  it("hides payment methods that are not enabled", async () => {
    await expectError(placeOrder({ customer, fulfillment: "pickup", payment_method: "online",
      items: [{ product_id: teaId, quantity: 1 }] }), /PAYMENT_METHOD_UNAVAILABLE/);
  });

  it("is not callable by browsers (anon / authenticated)", async () => {
    await expectError(as(U.customer, (tx) => tx.query(`select public.place_order('{}'::jsonb)`)));
    await expectError(as(null, (tx) => tx.query(`select public.place_order('{}'::jsonb)`)));
  });

  it("blocked customers cannot order", async () => {
    await db.query(`insert into public.customers (business_id, full_name, phone, status) values ($1, 'Spam', '+998909999999', 'blocked')`, [BIZ]);
    await expectError(placeOrder({ customer: { name: "Spam", phone: "+998909999999" }, fulfillment: "pickup",
      payment_method: "cash", items: [{ product_id: teaId, quantity: 1 }] }), /CUSTOMER_BLOCKED/);
  });
});

describe("status changes notify the customer", () => {
  it("sends the 'ready' message in both languages and Telegram on cancel", async () => {
    const r = await placeOrder({ customer, fulfillment: "pickup", payment_method: "cash", user_id: U.customer,
      items: [{ product_id: cakeId, variant_id: variant1kg, quantity: 1 }] });
    for (const s of ["confirmed", "preparing", "ready"]) {
      await as(U.owner, (tx) => tx.query(`select public.set_order_status($1, $2::public.order_status)`, [r.order_id, s]));
    }
    const n = await db.query<{ body: R }>(
      `select body from public.notifications where user_id = $1 and event = 'order.ready' order by created_at desc limit 1`, [U.customer]);
    expect(n.rows[0].body.uz).toContain("olib ketishingiz");
    expect(n.rows[0].body.ru).toContain("дождаться доставки");

    await as(U.owner, (tx) => tx.query(`select public.set_order_status($1, 'cancelled', 'test')`, [r.order_id]));
    const ob = await db.query(`select * from public.notification_outbox where dedupe_key like $1`, [`order.cancelled:${r.order_id}:%`]);
    expect(ob.rows.length).toBe(1);
  });
});

describe("custom cake workflow", () => {
  it("request → quote → customer accepts → order → kitchen → status sync", async () => {
    const created = await svc(async (tx) => (await tx.query<{ r: R }>(`select public.create_custom_cake_request($1::jsonb) r`, [{
      business_id: BIZ, user_id: U.customer, customer_name: "Malika", customer_phone: "+998905556677",
      required_at: new Date(Date.now() + 3 * 864e5).toISOString(), cake_type: "Ikki qavatli", weight_grams: 3000,
      inscription: "Tug'ilgan kuning bilan!", images: [{ path: `${BIZ}/x/a.jpg`, mime: "image/jpeg", size: 1234 }],
    }])).rows[0].r);
    expect(String(created.request_number)).toMatch(/^SC-K-\d{5}$/);
    const imgs = await db.query(`select * from public.custom_cake_images where request_id = $1`, [created.request_id]);
    expect(imgs.rows.length).toBe(1);
    const tg = await db.query(`select * from public.notification_outbox where event = 'custom_cake.received'`);
    expect(tg.rows.length).toBe(1);

    // too short lead time
    await expectError(svc((tx) => tx.query(`select public.create_custom_cake_request($1::jsonb)`, [{
      business_id: BIZ, customer_name: "X", customer_phone: "+998905556670",
      required_at: new Date(Date.now() + 3600e3).toISOString() }])), /LEAD_TIME_TOO_SHORT/);

    // cannot convert before acceptance
    await expectError(as(U.owner, (tx) => tx.query(`select public.convert_custom_cake_to_order($1)`, [created.request_id])), /QUOTE_NOT_ACCEPTED/);

    await as(U.owner, (tx) => tx.query(
      `update public.custom_cake_requests set status = 'quoted', quoted_price = 650000, quoted_at = now(), quoted_by = $2 where id = $1`,
      [created.request_id, U.owner]));
    const quoteNote = await db.query(`select * from public.notifications where user_id = $1 and event = 'custom_cake.quoted'`, [U.customer]);
    expect(quoteNote.rows.length).toBe(1);

    const tracked = await as(null, async (tx) => (await tx.query<{ t: R }>(`select public.track_custom_cake($1) t`, [created.tracking_token])).rows[0].t);
    expect(tracked.quoted_price).toBe(650000);

    await as(null, (tx) => tx.query(`select public.respond_to_cake_quote($1, true)`, [created.tracking_token]));
    const conv = await as(U.owner, async (tx) => (await tx.query<{ r: R }>(`select public.convert_custom_cake_to_order($1) r`, [created.request_id])).rows[0].r);
    const ticket = await db.query<R>(`select * from public.kitchen_tickets where order_id = $1`, [conv.order_id]);
    expect(ticket.rows[0].is_custom_cake).toBe(true);
    expect(ticket.rows[0].status).toBe("confirmed");

    await as(U.kitchen, (tx) => tx.query(`select public.kitchen_accept($1)`, [conv.order_id]));
    await as(U.kitchen, (tx) => tx.query(`select public.set_order_status($1, 'preparing', null, 'kitchen')`, [conv.order_id]));
    let st = await db.query<{ status: string }>(`select status from public.custom_cake_requests where id = $1`, [created.request_id]);
    expect(st.rows[0].status).toBe("in_production");
    await as(U.kitchen, (tx) => tx.query(`select public.set_order_status($1, 'ready', null, 'kitchen')`, [conv.order_id]));
    await as(U.owner, (tx) => tx.query(`select public.set_order_status($1, 'picked_up')`, [conv.order_id]));
    st = await db.query<{ status: string }>(`select status from public.custom_cake_requests where id = $1`, [created.request_id]);
    expect(st.rows[0].status).toBe("delivered");
    const acc = await db.query<{ accepted_by: string }>(`select accepted_by from public.kitchen_tickets where order_id = $1`, [conv.order_id]);
    expect(acc.rows[0].accepted_by).toBe(U.kitchen);
  });

  it("customers cannot use kitchen RPCs", async () => {
    const o = await db.query<{ id: string }>(`select id from public.orders limit 1`);
    await expectError(as(U.customer, (tx) => tx.query(`select public.kitchen_accept($1)`, [o.rows[0].id])), /FORBIDDEN/);
  });
});

describe("reservations", () => {
  function nextWeekday(dow: number, hour: number) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + ((dow + 7 - d.getUTCDay()) % 7 || 7) + 7);
    d.setUTCHours(hour - 5, 0, 0, 0); // Tashkent = UTC+5
    return d.toISOString();
  }
  const book = (starts_at: string, guests = 2) => svc(async (tx) => (await tx.query<{ r: R }>(
    `select public.create_reservation($1::jsonb) r`,
    [{ business_id: BIZ, customer_name: "Dilnoza", customer_phone: "+998907770011", guests, starts_at }])).rows[0].r);

  it("auto-assigns the smallest fitting table and prevents double booking", async () => {
    await db.query(`insert into public.cafe_tables (business_id, label, capacity) values ($1,'A1',2),($1,'B1',6)`, [BIZ]);
    const at = nextWeekday(3, 18); // Wednesday 18:00
    const a = await book(at, 2);
    const b = await book(at, 2); // A1 taken → B1
    const tables = await db.query<{ label: string }>(
      `select t.label from public.reservations r join public.cafe_tables t on t.id = r.table_id where r.id in ($1,$2) order by t.capacity`,
      [a.reservation_id, b.reservation_id]);
    expect(tables.rows.map((r) => r.label)).toEqual(["A1", "B1"]);
    await expectError(book(at, 2), /NO_TABLE_AVAILABLE/);
  });

  it("respects working hours and closed days", async () => {
    await expectError(book(nextWeekday(3, 6)), /OUTSIDE_WORKING_HOURS/);
    await expectError(book(nextWeekday(0, 15)), /OUTSIDE_WORKING_HOURS/); // Sunday closed
  });

  it("notifies on confirmation and reschedule", async () => {
    const r = await svc(async (tx) => (await tx.query<{ r: R }>(`select public.create_reservation($1::jsonb) r`, [{
      business_id: BIZ, user_id: U.customer, customer_name: "Ali", customer_phone: "+998901112233", guests: 4,
      starts_at: nextWeekday(4, 19) }])).rows[0].r);
    await as(U.owner, (tx) => tx.query(`update public.reservations set status = 'confirmed' where id = $1`, [r.reservation_id]));
    await as(U.owner, (tx) => tx.query(
      `update public.reservations set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' where id = $1`,
      [r.reservation_id]));
    const n = await db.query<{ event: string }>(
      `select event from public.notifications where user_id = $1 and event like 'reservation.%' order by created_at`, [U.customer]);
    expect(n.rows.map((x) => x.event)).toEqual(["reservation.received", "reservation.confirmed", "reservation.changed"]);
  });
});

describe("delivery assignment", () => {
  it("only accepts active delivery staff for delivery orders", async () => {
    const r = await placeOrder({ customer, fulfillment: "delivery", payment_method: "cash", delivery_zone_id: zoneId,
      address_line: "Mustaqillik 1", items: [{ product_id: cakeId, variant_id: variant1kg, quantity: 1 }] });
    await expectError(as(U.owner, (tx) => tx.query(
      `insert into public.delivery_assignments (order_id, courier_id) values ($1, $2)`, [r.order_id, U.kitchen])), /INVALID_COURIER/);
    await as(U.owner, (tx) => tx.query(
      `insert into public.delivery_assignments (order_id, courier_id) values ($1, $2)`, [r.order_id, U.courier]));
  });
});

describe("dashboard statistics", () => {
  it("returns real numbers for managers only", async () => {
    const s = await as(U.owner, async (tx) => (await tx.query<{ s: R }>(`select public.admin_dashboard_stats($1) s`, [BIZ])).rows[0].s);
    const counted = await db.query<{ n: number }>(`select count(*)::int n from public.orders`);
    expect(s.total_orders).toBe(counted.rows[0].n);
    expect((s.daily as unknown[]).length).toBe(30);
    expect((s.monthly as unknown[]).length).toBe(12);
    expect((s.best_sellers as unknown[]).length).toBeGreaterThan(0);
    await expectError(as(U.kitchen, (tx) => tx.query(`select public.admin_dashboard_stats($1)`, [BIZ])), /FORBIDDEN/);
  });
});

describe("quote_order", () => {
  it("returns the same totals as place_order without saving anything", async () => {
    const before = await db.query<{ n: number }>(`select count(*)::int n from public.orders`);
    const counter = await db.query<{ v: number }>(`select value::int v from private.business_counters where kind = 'order'`);
    const q = await svc(async (tx) => (await tx.query<{ r: R }>(`select public.quote_order($1::jsonb) r`, [{
      business_id: BIZ, customer, fulfillment: "delivery", payment_method: "cash", delivery_zone_id: zoneId,
      address_line: "Mustaqillik 1", items: [{ product_id: cakeId, variant_id: variant1kg, quantity: 1 }] }])).rows[0].r);
    expect(q).toMatchObject({ subtotal: 200000, delivery_fee: 15000, total: 215000 });
    expect((q.lines as unknown[]).length).toBe(1);
    const after = await db.query<{ n: number }>(`select count(*)::int n from public.orders`);
    const counter2 = await db.query<{ v: number }>(`select value::int v from private.business_counters where kind = 'order'`);
    expect(after.rows[0].n).toBe(before.rows[0].n);
    expect(counter2.rows[0].v).toBe(counter.rows[0].v);
  });

  it("propagates validation errors", async () => {
    await expectError(svc((tx) => tx.query(`select public.quote_order($1::jsonb)`, [{
      business_id: BIZ, customer, fulfillment: "pickup", payment_method: "cash", discount_code: "NOPE",
      items: [{ product_id: cakeId, variant_id: variant1kg, quantity: 1 }] }])), /DISCOUNT_INVALID/);
  });
});
