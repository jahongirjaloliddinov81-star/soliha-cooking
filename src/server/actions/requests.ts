"use server";

import { after } from "next/server";
import { z } from "zod";
import { fail, toBusinessError, type ActionResult } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeUzPhone } from "@/lib/utils";
import { getBusiness } from "@/server/business";
import { processOutbox } from "@/server/notify/outbox";
import { rateLimit } from "@/server/request";

const phone = z.string().transform((v, ctx) => normalizeUzPhone(v) ?? (ctx.addIssue({ code: "custom", message: "phone" }), z.NEVER));
const issues = (e: z.ZodError) => Object.fromEntries(e.issues.map((i) => [String(i.path[0]), i.message]));

const catering = z.object({
  full_name: z.string().trim().min(2).max(120),
  phone,
  event_type: z.string().trim().min(2).max(80),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  guests: z.coerce.number().int().min(1).max(5000),
  requirements: z.string().trim().max(2000).optional(),
  website: z.string().max(0).optional(), // honeypot
});

/** Catering quotation request (stored privately, admins notified in Telegram). */
export async function submitCateringRequest(_: unknown, form: FormData): Promise<ActionResult> {
  const parsed = catering.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("VALIDATION", issues(parsed.error));
  if (!(await rateLimit("catering", 5, 3600))) return fail("RATE_LIMITED");
  const business = await getBusiness();
  if (!business) return fail("GENERIC");
  const p = { ...parsed.data, website: undefined };
  const { error } = await createAdminClient().rpc("create_catering_request", { p: { business_id: business.id, ...p } });
  if (error) return fail(toBusinessError(error));
  after(() => processOutbox({ limit: 10 }));
  return { ok: true };
}

const job = z.object({
  vacancy_id: z.union([z.uuid(), z.literal("")]).optional(),
  full_name: z.string().trim().min(2).max(120),
  phone,
  experience: z.string().trim().max(2000).optional(),
  website: z.string().max(0).optional(),
});

/** Job application for a vacancy (or an open application). */
export async function submitJobApplication(_: unknown, form: FormData): Promise<ActionResult> {
  const parsed = job.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("VALIDATION", issues(parsed.error));
  if (!(await rateLimit("job-application", 5, 3600))) return fail("RATE_LIMITED");
  const business = await getBusiness();
  if (!business) return fail("GENERIC");
  const p = { ...parsed.data, website: undefined };
  const { error } = await createAdminClient().rpc("create_job_application", { p: { business_id: business.id, ...p } });
  if (error) return fail(toBusinessError(error));
  after(() => processOutbox({ limit: 10 }));
  return { ok: true };
}
