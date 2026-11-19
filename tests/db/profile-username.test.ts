/** Customer usernames: format checked, unique, and only the owner can change their own profile. */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, asUser, createDb, expectError } from "./helpers";

const A = "00000000-0000-4000-8000-0000000000d1";
const B = "00000000-0000-4000-8000-0000000000d2";
let db: PGlite;

beforeAll(async () => {
  db = await createDb();
  await addUser(db, A, "Customer A");
  await addUser(db, B, "Customer B");
}, 120_000);

describe("profile username", () => {
  it("a customer can set their own username, birthday and finish sign-up", async () => {
    const r = await asUser(db)(A, (tx) =>
      tx.query<{ username: string }>(`update public.profiles set username = 'malika_02', birth_date = '1999-05-01', onboarded_at = now() where id = $1 returning username`, [A]),
    );
    expect(r.rows[0].username).toBe("malika_02");
  });

  it("usernames are unique", async () => {
    await expectError(asUser(db)(B, (tx) => tx.query(`update public.profiles set username = 'malika_02' where id = $1`, [B])), /duplicate key|unique/);
  });

  it("rejects badly formed usernames", async () => {
    for (const bad of ["ab", "Malika", "_start", "has space", "x".repeat(31)]) {
      await expectError(asUser(db)(B, (tx) => tx.query(`update public.profiles set username = $2 where id = $1`, [B, bad])));
    }
  });

  it("a customer cannot change someone else's profile", async () => {
    const r = await asUser(db)(B, (tx) => tx.query(`update public.profiles set username = 'stolen' where id = $1`, [A]));
    expect(r.affectedRows ?? 0).toBe(0);
  });
});
