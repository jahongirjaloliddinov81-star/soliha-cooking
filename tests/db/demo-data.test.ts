import type { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, asUser, BIZ, createDb, expectError, root } from "./helpers";

const OWNER = "00000000-0000-4000-8000-0000000000c1";
const KITCHEN = "00000000-0000-4000-8000-0000000000c2";
let db: PGlite;

beforeAll(async () => {
  db = await createDb({ demo: true });
  await addUser(db, OWNER, "Owner");
  await addUser(db, KITCHEN, "Cook");
  await db.query(`insert into public.staff_members (business_id, user_id, role) values ($1,$2,'admin'),($1,$3,'kitchen')`, [BIZ, OWNER, KITCHEN]);
}, 60_000);

describe("demo data", () => {
  it("creates flagged demo products, orders, reviews and gallery", async () => {
    const r = await db.query<Record<string, number>>(`select
      (select count(*)::int from public.products where is_demo) products,
      (select count(*)::int from public.products where not is_demo) real_products,
      (select count(*)::int from public.orders where is_demo) orders,
      (select count(*)::int from public.orders where not is_demo) real_orders,
      (select count(*)::int from public.reviews where is_demo and author_name ~ '^(Namuna|Образец):') labelled_reviews,
      (select count(*)::int from public.gallery_images where is_demo) gallery,
      (select count(*)::int from public.customers where is_demo) demo_customers`);
    expect(r.rows[0]).toMatchObject({ products: 17, real_products: 0, orders: 24, real_orders: 0, labelled_reviews: 4, gallery: 8, demo_customers: 8 });
  });

  it("is idempotent", async () => {
    await db.exec(readFileSync(join(root, "supabase", "seed-demo.sql"), "utf8"));
    const r = await db.query<{ n: number }>(`select count(*)::int n from public.products where is_demo`);
    expect(r.rows[0].n).toBe(17);
  });

  it("feeds real numbers into the dashboard", async () => {
    const as = asUser(db);
    const s = await as(OWNER, async (tx) => (await tx.query<{ s: Record<string, number> }>(`select public.admin_dashboard_stats($1) s`, [BIZ])).rows[0].s);
    expect(s.total_orders).toBe(24);
    expect(s.cancelled_orders).toBeGreaterThan(0);
    expect(s.total_revenue).toBeGreaterThan(0);
  });

  it("can be purged by a manager only", async () => {
    const as = asUser(db);
    await expectError(as(KITCHEN, (tx) => tx.query(`select public.purge_demo_data($1)`, [BIZ])), /FORBIDDEN/);
    await as(OWNER, (tx) => tx.query(`select public.purge_demo_data($1)`, [BIZ]));
    const r = await db.query<Record<string, number>>(`select
      (select count(*)::int from public.products where is_demo) p,
      (select count(*)::int from public.orders where is_demo) o,
      (select count(*)::int from public.customers where is_demo) c`);
    expect(r.rows[0]).toEqual({ p: 0, o: 0, c: 0 });
    const cats = await db.query<{ n: number }>(`select count(*)::int n from public.categories`);
    expect(cats.rows[0].n).toBe(12); // categories stay (admin edits or deletes them)
  });
});
