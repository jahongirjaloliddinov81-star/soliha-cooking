import "server-only";
import { revalidatePath } from "next/cache";
import { assertCapability, AuthorizationError } from "@/lib/auth/guards";
import type { Capability } from "@/lib/auth/permissions";
import { fail, toBusinessError, type ActionResult } from "@/lib/errors";
import type { I18nText } from "@/lib/i18n/text";
import { createClient } from "@/lib/supabase/server";
import { getBusiness } from "@/server/business";

/** Read a bilingual field pair (<name>_uz, <name>_ru) from a form. */
export function i18n(form: FormData, name: string, max = 3000): I18nText | null {
  const uz = String(form.get(`${name}_uz`) ?? "").trim().slice(0, max);
  const ru = String(form.get(`${name}_ru`) ?? "").trim().slice(0, max);
  if (!uz && !ru) return null;
  return ru ? { uz: uz || ru, ru } : { uz };
}

export const str = (form: FormData, k: string, max = 500) => {
  const v = String(form.get(k) ?? "").trim().slice(0, max);
  return v || null;
};
export const bool = (form: FormData, k: string) => form.get(k) === "on" || form.get(k) === "true";
export const int = (form: FormData, k: string) => {
  const raw = String(form.get(k) ?? "").replace(/[\s ]/g, "");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n) : null;
};

export function slugify(s: string) {
  const map: Record<string, string> = { "o'": "o", "g'": "g", "ʻ": "", "'": "", ш: "sh", ч: "ch", щ: "sch", ж: "zh", ю: "yu", я: "ya", ё: "yo", х: "h", ц: "ts", й: "y", ы: "y", э: "e" };
  const lat = "абвгдезиклмнопрстуф";
  const latTo = "abvgdeziklmnoprstuf";
  let out = s.toLowerCase();
  for (const [k, v] of Object.entries(map)) out = out.split(k).join(v);
  out = [...out].map((c) => (lat.includes(c) ? latTo[lat.indexOf(c)] : c)).join("");
  return out.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "item";
}

/**
 * Wrap a privileged server action: capability check (server-side), the
 * current business, a user-scoped Supabase client (RLS + audit actor),
 * error mapping and cache revalidation.
 */
export async function adminAction<T = undefined>(
  capability: Capability,
  fn: (ctx: { db: Awaited<ReturnType<typeof createClient>>; businessId: string; userId: string; roles: string[] }) => Promise<T | ActionResult<unknown>>,
  revalidate: string | string[] = "/[locale]/admin",
): Promise<ActionResult<T>> {
  try {
    const user = await assertCapability(capability);
    const business = await getBusiness();
    if (!business) return fail("GENERIC");
    const db = await createClient();
    const r = await fn({ db, businessId: business.id, userId: user.id, roles: user.roles });
    if (r && typeof r === "object" && "ok" in r && (r as ActionResult).ok === false) return r as ActionResult<T>;
    for (const p of Array.isArray(revalidate) ? revalidate : [revalidate]) revalidatePath(p, "layout");
    return { ok: true, data: r as T } as ActionResult<T>;
  } catch (e) {
    if (e instanceof AuthorizationError) return fail("FORBIDDEN");
    console.error("[admin action]", e);
    return fail(toBusinessError(e));
  }
}

/** Throw on Supabase errors inside adminAction. */
export function must<T>(r: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (r.error) throw new Error(r.error.message);
  return r.data as NonNullable<T>;
}
