/** Phone login tables must be reachable only by the server (service role). */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, asService, asUser, createDb, expectError } from "./helpers";

const USER = "00000000-0000-4000-8000-0000000000c1";
let db: PGlite;

beforeAll(async () => {
  db = await createDb();
  await addUser(db, USER, "Some Customer");
  await asService(db)(async (tx) => {
    await tx.query(`insert into public.phone_login_requests (phone, token) values ('+998901234567', 'tok_abcdefghijk')`);
    await tx.query(`insert into public.telegram_phone_links (phone, chat_id, tg_user_id) values ('+998901234567', 111, 111)`);
  });
}, 120_000);

describe("phone login storage", () => {
  for (const table of ["phone_login_requests", "telegram_phone_links"]) {
    it(`${table}: anonymous visitors cannot read or write`, async () => {
      await expectError(asUser(db)(null, (tx) => tx.query(`select * from public.${table}`)), /permission denied/);
      await expectError(asUser(db)(null, (tx) => tx.query(`delete from public.${table}`)), /permission denied/);
    });
    it(`${table}: signed-in customers cannot read or write`, async () => {
      await expectError(asUser(db)(USER, (tx) => tx.query(`select * from public.${table}`)), /permission denied/);
      await expectError(asUser(db)(USER, (tx) => tx.query(`update public.${table} set phone = phone`)), /permission denied/);
    });
  }

  it("the server can read requests", async () => {
    const r = await asService(db)((tx) => tx.query<{ n: number }>(`select count(*)::int n from public.phone_login_requests`));
    expect(r.rows[0].n).toBe(1);
  });

  it("rejects malformed phone numbers", async () => {
    await expectError(asService(db)((tx) => tx.query(`insert into public.phone_login_requests (phone, token) values ('12345', 'tok_zzzzzzzzzzzz')`)));
  });
});
