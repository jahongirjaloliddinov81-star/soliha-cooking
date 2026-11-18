/**
 * Database schema & security tests.
 * Runs every migration + seed inside an in-memory Postgres (PGlite) and checks
 * row-level security, role permissions and business rules.
 *   npm run test:db
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { beforeAll, describe, expect, it } from "vitest";

const root = join(__dirname, "..", "..");
const BIZ = "5c000000-0000-4000-8000-000000000001";
const U = {
  owner: "00000000-0000-4000-8000-0000000000a1",
  kitchen: "00000000-0000-4000-8000-0000000000a2",
  courier: "00000000-0000-4000-8000-0000000000a3",
  customer: "00000000-0000-4000-8000-0000000000a4",
  stranger: "00000000-0000-4000-8000-0000000000a5",
  manager: "00000000-0000-4000-8000-0000000000a6",
};

let db: PGlite;

type Role = "anon" | "authenticated";
async function as<T>(uid: string | null, fn: (tx: Transaction) => Promise<T>, role: Role = "authenticated") {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? ""]);
    await tx.exec(`set local role ${uid ? role : "anon"}`);
    return fn(tx);
  });
}
async function expectError(p: Promise<unknown>, match?: RegExp) {
  let err: unknown;
  try {
    await p;
  } catch (e) {
    err = e;
  }
  expect(err, "expected the operation to fail").toBeDefined();
  if (match) expect(String((err as Error).message)).toMatch(match);
}

let orderId = "";
let orderToken = "";

beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist, pg_trgm, pgcrypto } });
  await db.exec(readFileSync(join(__dirname, "supabase-stub.sql"), "utf8"));
  const dir = join(root, "supabase", "migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    try {
      await db.exec(readFileSync(join(dir, f), "utf8"));
    } catch (e) {
      throw new Error(`Migration ${f} failed: ${(e as Error).message}`);
    }
  }
  await db.exec(readFileSync(join(root, "supabase", "seed.sql"), "utf8"));

  for (const [name, id] of Object.entries(U)) {
    await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [
      id,
      `${name}@example.test`,
      { full_name: `${name[0].toUpperCase()}${name.slice(1)} Testov`, locale: "uz" },
    ]);
  }
  await db.query(
    `insert into public.staff_members (business_id, user_id, role) values
      ($1, $2, 'super_admin'), ($1, $3, 'kitchen'), ($1, $4, 'delivery'), ($1, $5, 'order_manager')`,
    [BIZ, U.owner, U.kitchen, U.courier, U.manager],
  );
}, 60_000);

describe("migrations & seed", () => {
  it("creates the business, settings and demo categories", async () => {
    const r = await db.query<{ n: number }>(`select count(*)::int n from public.categories where is_demo`);
    expect(r.rows[0].n).toBe(12);
    const s = await db.query<{ phones: string[] }>(`select phones from public.business_settings`);
    expect(s.rows[0].phones).toEqual(["+998957777033", "+998941500333"]);
  });

  it("auto-creates a profile for each new auth user", async () => {
    const r = await db.query<{ n: number }>(`select count(*)::int n from public.profiles`);
    expect(r.rows[0].n).toBe(Object.keys(U).length);
  });

  it("generates sequential human-readable numbers", async () => {
    const r = await db.query<{ a: string; b: string }>(
      `select private.next_number($1, 'test') a, private.next_number($1, 'test') b`,
      [BIZ],
    );
    expect(r.rows[0]).toEqual({ a: "SC-00001", b: "SC-00002" });
  });

  it("rejects translated text without Uzbek", async () => {
    await expectError(
      db.query(`insert into public.categories (business_id, slug, name) values ($1, 'x-bad', '{"ru":"Только"}')`, [BIZ]),
    );
  });
});

describe("public access (anonymous visitor)", () => {
  it("can read active categories and settings", async () => {
    const n = await as(null, async (tx) =>
      (await tx.query<{ n: number }>(`select count(*)::int n from public.categories`)).rows[0].n,
    );
    expect(n).toBe(12);
  });

  it("cannot see discount codes, orders or staff", async () => {
    await db.query(
      `insert into public.discount_codes (business_id, code, type, value) values ($1, 'SECRET10', 'percent', 10)`,
      [BIZ],
    );
    const rows = await as(null, async (tx) => ({
      codes: (await tx.query(`select * from public.discount_codes`)).rows.length,
      staff: (await tx.query(`select * from public.staff_members`)).rows.length,
    }));
    expect(rows).toEqual({ codes: 0, staff: 0 });
  });

  it("cannot insert an order directly", async () => {
    await expectError(
      as(null, (tx) =>
        tx.query(
          `insert into public.orders (business_id, order_number, customer_id, customer_name, customer_phone,
             fulfillment, subtotal, total, payment_method) values ($1,'X',gen_random_uuid(),'a','+998900000000','pickup',1,1,'cash')`,
          [BIZ],
        ),
      ),
    );
  });
});

describe("order lifecycle & role permissions", () => {
  beforeAll(async () => {
    // Simulates the trusted server-side checkout (service role).
    const c = await db.query<{ id: string }>(
      `insert into public.customers (business_id, user_id, full_name, phone) values ($1, $2, 'Ali Valiyev', '+998901112233') returning id`,
      [BIZ, U.customer],
    );
    const o = await db.query<{ id: string; tracking_token: string }>(
      `insert into public.orders (business_id, order_number, customer_id, user_id, customer_name, customer_phone,
         fulfillment, address_line, subtotal, delivery_fee, total, payment_method, customer_note)
       values ($1, private.next_number($1, 'order'), $2, $3, 'Ali Valiyev', '+998901112233',
         'delivery', 'Uchqo''rg''on, Mustaqillik 1', 300000, 15000, 315000, 'cash', 'Yozuv: Tabriklaymiz!')
       returning id, tracking_token`,
      [BIZ, c.rows[0].id, U.customer],
    );
    orderId = o.rows[0].id;
    orderToken = o.rows[0].tracking_token;
    await db.query(
      `insert into public.order_items (order_id, product_name, variant_name, weight_grams, unit_price, quantity, line_total)
       values ($1, '{"uz":"Shokoladli tort","ru":"Шоколадный торт"}', '{"uz":"2 kg"}', 2000, 300000, 1, 300000)`,
      [orderId],
    );
  });

  it("creates a privacy-safe kitchen ticket automatically", async () => {
    const t = await db.query<Record<string, unknown>>(`select * from public.kitchen_tickets where order_id = $1`, [orderId]);
    expect(t.rows[0].customer_name).toBe("Ali");
    expect((t.rows[0].items as unknown[]).length).toBe(1);
    expect(Object.keys(t.rows[0])).not.toContain("customer_phone");
  });

  it("customer sees own order; stranger does not", async () => {
    const mine = await as(U.customer, async (tx) => (await tx.query(`select id from public.orders`)).rows.length);
    const theirs = await as(U.stranger, async (tx) => (await tx.query(`select id from public.orders`)).rows.length);
    expect(mine).toBe(1);
    expect(theirs).toBe(0);
  });

  it("kitchen cannot read orders (phone/address) but can read tickets", async () => {
    const r = await as(U.kitchen, async (tx) => ({
      orders: (await tx.query(`select id from public.orders`)).rows.length,
      tickets: (await tx.query(`select order_id from public.kitchen_tickets`)).rows.length,
    }));
    expect(r).toEqual({ orders: 0, tickets: 1 });
  });

  it("blocks direct status updates (must use set_order_status)", async () => {
    await expectError(
      as(U.owner, (tx) => tx.query(`update public.orders set status = 'confirmed' where id = $1`, [orderId])),
      /set_order_status/,
    );
  });

  it("kitchen cannot confirm or skip steps", async () => {
    await expectError(
      as(U.kitchen, (tx) => tx.query(`select public.set_order_status($1, 'confirmed')`, [orderId])),
      /Not allowed/,
    );
  });

  it("customer cannot change status", async () => {
    await expectError(
      as(U.customer, (tx) => tx.query(`select public.set_order_status($1, 'cancelled')`, [orderId])),
      /Not allowed/,
    );
  });

  it("runs the full flow: manager → kitchen → courier", async () => {
    await as(U.manager, (tx) => tx.query(`select public.set_order_status($1, 'confirmed', null, 'admin')`, [orderId]));
    await as(U.kitchen, (tx) => tx.query(`select public.set_order_status($1, 'preparing', null, 'kitchen')`, [orderId]));
    await as(U.kitchen, (tx) => tx.query(`select public.set_order_status($1, 'ready', null, 'kitchen')`, [orderId]));

    // Courier not yet assigned → cannot see or move the order
    await expectError(
      as(U.courier, (tx) => tx.query(`select public.set_order_status($1, 'handed_to_courier')`, [orderId])),
    );
    await as(U.manager, (tx) =>
      tx.query(`insert into public.delivery_assignments (order_id, courier_id, assigned_by) values ($1, $2, $3)`, [
        orderId,
        U.courier,
        U.manager,
      ]),
    );
    const seen = await as(U.courier, async (tx) => (await tx.query(`select address_line from public.orders`)).rows.length);
    expect(seen).toBe(1);

    for (const s of ["handed_to_courier", "on_the_way", "delivered"]) {
      await as(U.courier, (tx) => tx.query(`select public.set_order_status($1, $2::public.order_status, null, 'delivery')`, [orderId, s]));
    }
    const h = await db.query<{ to_status: string }>(
      `select to_status from public.order_status_history where order_id = $1 order by id`,
      [orderId],
    );
    expect(h.rows.map((r) => r.to_status)).toEqual([
      "confirmed", "preparing", "ready", "handed_to_courier", "on_the_way", "delivered",
    ]);
    const a = await db.query<{ status: string }>(`select status from public.delivery_assignments where order_id = $1`, [orderId]);
    expect(a.rows[0].status).toBe("delivered");
    const t = await db.query<{ status: string }>(`select status from public.kitchen_tickets where order_id = $1`, [orderId]);
    expect(t.rows[0].status).toBe("delivered");
  });

  it("closed orders cannot change again", async () => {
    await expectError(
      as(U.owner, (tx) => tx.query(`select public.set_order_status($1, 'cancelled')`, [orderId])),
      /closed/,
    );
  });

  it("guest tracking works with the token only", async () => {
    const r = await as(null, async (tx) =>
      (await tx.query<{ t: { status: string; history: unknown[] } }>(`select public.track_order($1) t`, [orderToken])).rows[0].t,
    );
    expect(r.status).toBe("delivered");
    expect(r.history.length).toBe(6);
    const none = await as(null, async (tx) =>
      (await tx.query<{ t: unknown }>(`select public.track_order(gen_random_uuid()) t`)).rows[0].t,
    );
    expect(none).toBeNull();
  });
});

describe("staff roles cannot be self-assigned", () => {
  it("a customer cannot make themselves admin", async () => {
    await expectError(
      as(U.customer, (tx) =>
        tx.query(`insert into public.staff_members (business_id, user_id, role) values ($1, $2, 'super_admin')`, [BIZ, U.customer]),
      ),
    );
  });
  it("an order manager cannot grant roles", async () => {
    await expectError(
      as(U.manager, (tx) =>
        tx.query(`insert into public.staff_members (business_id, user_id, role) values ($1, $2, 'admin')`, [BIZ, U.stranger]),
      ),
    );
  });
  it("my_staff_roles returns only the caller's roles", async () => {
    const r = await as(U.kitchen, async (tx) => (await tx.query<{ role: string }>(`select role from public.my_staff_roles()`)).rows);
    expect(r).toEqual([{ role: "kitchen" }]);
  });
});

describe("reviews", () => {
  it("customers can submit pending reviews only", async () => {
    await as(U.customer, (tx) =>
      tx.query(`insert into public.reviews (business_id, user_id, author_name, rating, body) values ($1,$2,'Ali',5,'Zo''r!')`, [
        BIZ,
        U.customer,
      ]),
    );
    await expectError(
      as(U.customer, (tx) =>
        tx.query(`insert into public.reviews (business_id, user_id, author_name, rating, status) values ($1,$2,'Ali',5,'approved')`, [
          BIZ,
          U.customer,
        ]),
      ),
    );
    const visible = await as(null, async (tx) => (await tx.query(`select id from public.reviews`)).rows.length);
    expect(visible).toBe(0); // pending reviews are not public
  });
});

describe("reservations", () => {
  it("prevents double booking the same table", async () => {
    const t = await db.query<{ id: string }>(
      `insert into public.cafe_tables (business_id, label, capacity) values ($1, 'T1', 4) returning id`,
      [BIZ],
    );
    const ins = (start: string, end: string) =>
      db.query(
        `insert into public.reservations (business_id, reservation_number, table_id, customer_name, customer_phone, guests, starts_at, ends_at, status)
         values ($1, private.next_number($1,'reservation','R-'), $2, 'Test', '+998900000001', 2, $3, $4, 'confirmed')`,
        [BIZ, t.rows[0].id, start, end],
      );
    await ins("2026-12-01 18:00+05", "2026-12-01 20:00+05");
    await expectError(ins("2026-12-01 19:00+05", "2026-12-01 21:00+05"), /reservations_no_overlap/);
    await ins("2026-12-01 20:00+05", "2026-12-01 22:00+05"); // back-to-back is fine
  });

  it("rejects more guests than table capacity", async () => {
    const t = await db.query<{ id: string }>(`select id from public.cafe_tables where label = 'T1'`);
    await expectError(
      db.query(
        `insert into public.reservations (business_id, reservation_number, table_id, customer_name, customer_phone, guests, starts_at, ends_at)
         values ($1, 'SC-R-X', $2, 'Big', '+998900000002', 9, '2026-12-02 18:00+05', '2026-12-02 20:00+05')`,
        [BIZ, t.rows[0].id],
      ),
      /capacity/,
    );
  });
});

describe("custom cake quotations", () => {
  it("customer can accept a quote via tracking token, only once", async () => {
    const r = await db.query<{ id: string; tracking_token: string }>(
      `insert into public.custom_cake_requests (business_id, request_number, customer_name, customer_phone, required_at, cake_type)
       values ($1, private.next_number($1,'custom_cake','K-'), 'Malika', '+998900000003', now() + interval '3 days', 'Ikki qavatli')
       returning id, tracking_token`,
      [BIZ],
    );
    const token = r.rows[0].tracking_token;
    await expectError(as(null, (tx) => tx.query(`select public.respond_to_cake_quote($1, true)`, [token])), /no open quotation/);
    await db.query(
      `update public.custom_cake_requests set status = 'quoted', quoted_price = 650000, quoted_at = now() where id = $1`,
      [r.rows[0].id],
    );
    const res = await as(null, async (tx) =>
      (await tx.query<{ s: string }>(`select public.respond_to_cake_quote($1, true) s`, [token])).rows[0].s,
    );
    expect(res).toBe("accepted");
    const h = await db.query<{ to_status: string }>(
      `select to_status from public.custom_cake_status_history where request_id = $1 order by id`,
      [r.rows[0].id],
    );
    expect(h.rows.map((x) => x.to_status)).toEqual(["new", "quoted", "accepted"]);
  });
});

describe("rate limiting & notifications outbox", () => {
  it("limits after the configured number of hits", async () => {
    const results: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      const r = await db.query<{ ok: boolean }>(`select public.hit_rate_limit('checkout:1.2.3.4', 3, 60) ok`);
      results.push(r.rows[0].ok);
    }
    expect(results).toEqual([true, true, true, false]);
  });

  it("deduplicates outbox messages", async () => {
    const ins = () =>
      db.query(
        `insert into public.notification_outbox (business_id, event, channel, recipient, payload, dedupe_key)
         values ($1, 'order.received', 'telegram', '123', '{}', 'order.received:X:123')`,
        [BIZ],
      );
    await ins();
    await expectError(ins(), /duplicate key/);
  });

  it("outbox and rate limiter are not callable by customers", async () => {
    await expectError(as(U.customer, (tx) => tx.query(`select * from public.claim_outbox_batch(5)`)));
    await expectError(as(U.customer, (tx) => tx.query(`select public.hit_rate_limit('x', 1, 60)`)));
  });
});
