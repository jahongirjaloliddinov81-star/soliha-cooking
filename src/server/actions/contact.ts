"use server";

import { after } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { fail, type ActionResult } from "@/lib/errors";
import { getSessionUser } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeUzPhone } from "@/lib/utils";
import { getBusiness } from "@/server/business";
import { processOutbox } from "@/server/notify/outbox";
import { rateLimit } from "@/server/request";

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().transform((v, ctx) => normalizeUzPhone(v) ?? (ctx.addIssue({ code: "custom", message: "phone" }), z.NEVER)),
  message: z.string().trim().min(5).max(2000),
  website: z.string().max(0).optional(), // honeypot
});

export async function sendContactMessage(_: unknown, form: FormData): Promise<ActionResult> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return fail("VALIDATION", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  }
  if (!(await rateLimit("contact", 5, 3600))) return fail("RATE_LIMITED");
  const business = await getBusiness();
  if (!business) return fail("GENERIC");
  const user = await getSessionUser();
  const { error } = await createAdminClient().rpc("create_contact_message", {
    p: { business_id: business.id, user_id: user?.id ?? null, locale: await getLocale(), ...parsed.data },
  });
  if (error) return fail("GENERIC");
  after(() => processOutbox({ limit: 10 }));
  return { ok: true };
}
