/** Site content: public reads only published rows, managers edit, requests are server-only and private. */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, asService, asUser, BIZ, createDb, expectError } from "./helpers";

const C = "00000000-0000-4000-8000-0000000000f1";
const M = "00000000-0000-4000-8000-0000000000f2";
let db: PGlite;

beforeAll(async () => {
  db = await createDb();
  await addUser(db, C, "Customer");
  await addUser(db, M, "Manager");
  await db.query(`insert into public.staff_members (business_id, user_id, role) values ($1, $2, 'admin')`, [BIZ, M]);
}, 120_000);

describe("site content", () => {
  it("active FAQ is readable by visitors, hidden FAQ is not", async () => {
    await asUser(db)(M, (tx) => tx.query(`insert into public.faq_items (business_id, question, answer, is_active) values ($1, '{"uz":"q1"}', '{"uz":"a1"}', true), ($1, '{"uz":"q2"}', '{"uz":"a2"}', false)`, [BIZ]));
    const r = await asUser(db)(null, (tx) => tx.query(`select count(*)::int n from public.faq_items`));
    expect((r.rows[0] as { n: number }).n).toBe(1);
  });

  it("visitors see only published, already-live news", async () => {
    await asUser(db)(M, (tx) =>
      tx.query(`insert into public.news_posts (business_id, kind, slug, title, is_published, published_at) values
        ($1, 'deal', 'live', '{"uz":"Live"}', true, now() - interval '1 hour'),
        ($1, 'news', 'draft', '{"uz":"Draft"}', false, now()),
        ($1, 'blog', 'future', '{"uz":"Future"}', true, now() + interval '2 days')`, [BIZ]),
    );
    const r = await asUser(db)(null, (tx) => tx.query<{ slug: string }>(`select slug from public.news_posts`));
    expect(r.rows.map((x) => x.slug)).toEqual(["live"]);
    const m = await asUser(db)(M, (tx) => tx.query(`select slug from public.news_posts`));
    expect(m.rows).toHaveLength(3);
  });

  it("customers cannot write content", async () => {
    await expectError(asUser(db)(C, (tx) => tx.query(`insert into public.faq_items (business_id, question, answer) values ($1, '{"uz":"q"}', '{"uz":"a"}')`, [BIZ])), /row-level security/);
    await expectError(asUser(db)(C, (tx) => tx.query(`insert into public.vacancies (business_id, title) values ($1, '{"uz":"x"}')`, [BIZ])), /row-level security/);
  });

  it("requests can only be created by the server and are hidden from customers", async () => {
    const p = { business_id: BIZ, full_name: "Ali", phone: "+998901234567", event_type: "To'y", event_date: "2099-01-01", guests: 120 };
    await expectError(asUser(db)(C, (tx) => tx.query(`select public.create_catering_request($1)`, [p])), /permission denied/);
    await asService(db)((tx) => tx.query(`select public.create_catering_request($1)`, [p]));
    const hidden = await asUser(db)(C, (tx) => tx.query(`select * from public.catering_requests`));
    expect(hidden.rows).toHaveLength(0);
    const seen = await asUser(db)(M, (tx) => tx.query(`select * from public.catering_requests`));
    expect(seen.rows).toHaveLength(1);
    await expectError(asService(db)((tx) => tx.query(`select public.create_catering_request($1)`, [{ ...p, event_date: "2000-01-01" }])), /INVALID_SCHEDULE/);
  });

  it("job applications must reference an active vacancy (or none)", async () => {
    const v = await asUser(db)(M, (tx) => tx.query<{ id: string }>(`insert into public.vacancies (business_id, title, is_active) values ($1, '{"uz":"Qandolatchi"}', false) returning id`, [BIZ]));
    const base = { business_id: BIZ, full_name: "Vali", phone: "+998901112233" };
    await expectError(asService(db)((tx) => tx.query(`select public.create_job_application($1)`, [{ ...base, vacancy_id: v.rows[0].id }])), /NOT_FOUND/);
    await asService(db)((tx) => tx.query(`select public.create_job_application($1)`, [base]));
    const r = await asUser(db)(C, (tx) => tx.query(`select * from public.job_applications`));
    expect(r.rows).toHaveLength(0);
  });
});
