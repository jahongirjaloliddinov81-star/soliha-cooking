import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { expect } from "vitest";

export const root = join(__dirname, "..", "..");
export const BIZ = "5c000000-0000-4000-8000-000000000001";

/** Fresh in-memory database with the Supabase stub, every migration and the seed. */
export async function createDb(opts: { demo?: boolean } = {}) {
  const db = new PGlite({ extensions: { btree_gist, pg_trgm, pgcrypto } });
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
  if (opts.demo) await db.exec(readFileSync(join(root, "supabase", "seed-demo.sql"), "utf8"));
  return db;
}

export async function addUser(db: PGlite, id: string, name: string) {
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [
    id,
    `${name.toLowerCase().replace(/\s+/g, ".")}@example.test`,
    { full_name: name, locale: "uz" },
  ]);
}

export function asUser(db: PGlite) {
  return async function as<T>(uid: string | null, fn: (tx: Transaction) => Promise<T>) {
    return db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? ""]);
      await tx.exec(`set local role ${uid ? "authenticated" : "anon"}`);
      return fn(tx);
    });
  };
}

/** Runs as the server (service_role, bypasses RLS) */
export function asService(db: PGlite) {
  return async function svc<T>(fn: (tx: Transaction) => Promise<T>) {
    return db.transaction(async (tx) => {
      await tx.exec(`set local role service_role`);
      return fn(tx);
    });
  };
}

export async function expectError(p: Promise<unknown>, match?: RegExp) {
  let err: unknown;
  try {
    await p;
  } catch (e) {
    err = e;
  }
  expect(err, "expected the operation to fail").toBeDefined();
  if (match) expect(String((err as Error).message)).toMatch(match);
}
