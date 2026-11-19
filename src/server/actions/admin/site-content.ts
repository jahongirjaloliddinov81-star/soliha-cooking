"use server";

import { z } from "zod";
import { fail } from "@/lib/errors";
import { adminAction, bool, i18n, int, must, slugify, str } from "@/server/admin/form";

const uuid = z.uuid();
const tz = (local: string | null) => (local ? new Date(`${local}:00+05:00`).toISOString() : null);
const PUBLIC = "/[locale]"; // public pages + admin
const time = (v: string | null) => (v && /^\d{2}:\d{2}$/.test(v) ? v : null);
const coord = (v: string | null, max: number) => {
  if (!v) return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && Math.abs(n) <= max ? n : null;
};

// ---------------------------------------------------------------- News & deals
export async function saveNewsPost(id: string | null, form: FormData) {
  const title = i18n(form, "title", 160);
  if (!title) return fail("VALIDATION");
  const kind = str(form, "kind", 10);
  if (!kind || !["deal", "news", "blog"].includes(kind)) return fail("VALIDATION");
  const slug = slugify(str(form, "slug", 80) ?? title.uz);
  return adminAction(
    "content.manage",
    async ({ db, businessId }) => {
      const row = {
        business_id: businessId, kind, slug, title,
        excerpt: i18n(form, "excerpt", 400), body: i18n(form, "body", 8000), image_path: str(form, "image_path", 500),
        published_at: tz(str(form, "published_at", 20)) ?? new Date().toISOString(), is_published: bool(form, "is_published"),
      };
      if (id) must(await db.from("news_posts").update(row).eq("id", id));
      else must(await db.from("news_posts").insert(row));
    },
    PUBLIC,
  );
}

export async function deleteNewsPost(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("content.manage", async ({ db }) => void must(await db.from("news_posts").delete().eq("id", id)), PUBLIC);
}

// ---------------------------------------------------------------- Branches
export async function saveBranch(id: string | null, form: FormData) {
  const name = i18n(form, "name", 120);
  const address = i18n(form, "address", 300);
  if (!name || !address) return fail("VALIDATION");
  const phone = str(form, "phone", 20)?.replace(/[\s()-]/g, "") ?? null;
  if (phone && !/^\+\d{9,15}$/.test(phone)) return fail("VALIDATION", { phone: "phone" });
  const map = str(form, "map_url", 500);
  if (map && !/^https:\/\//.test(map)) return fail("VALIDATION", { map_url: "url" });
  return adminAction(
    "content.manage",
    async ({ db, businessId }) => {
      const row = {
        business_id: businessId, name, address, phone,
        opens_at: time(str(form, "opens_at", 5)), closes_at: time(str(form, "closes_at", 5)),
        latitude: coord(str(form, "latitude", 20), 90), longitude: coord(str(form, "longitude", 20), 180),
        map_url: map, sort_order: int(form, "sort_order") ?? 0, is_active: bool(form, "is_active"),
      };
      if (id) must(await db.from("branches").update(row).eq("id", id));
      else must(await db.from("branches").insert(row));
    },
    PUBLIC,
  );
}

export async function deleteBranch(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("content.manage", async ({ db }) => void must(await db.from("branches").delete().eq("id", id)), PUBLIC);
}

// ---------------------------------------------------------------- Vacancies & applications
export async function saveVacancy(id: string | null, form: FormData) {
  const title = i18n(form, "title", 120);
  if (!title) return fail("VALIDATION");
  return adminAction(
    "content.manage",
    async ({ db, businessId }) => {
      const row = {
        business_id: businessId, title, description: i18n(form, "description", 3000), requirements: i18n(form, "requirements", 2000),
        schedule: i18n(form, "schedule", 200), sort_order: int(form, "sort_order") ?? 0, is_active: bool(form, "is_active"),
      };
      if (id) must(await db.from("vacancies").update(row).eq("id", id));
      else must(await db.from("vacancies").insert(row));
    },
    PUBLIC,
  );
}

export async function deleteVacancy(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("content.manage", async ({ db }) => void must(await db.from("vacancies").delete().eq("id", id)), PUBLIC);
}

const APP_STATUS = ["new", "reviewed", "invited", "rejected"];
export async function setApplicationStatus(id: string, status: string) {
  if (!uuid.safeParse(id).success || !APP_STATUS.includes(status)) return fail("VALIDATION");
  return adminAction("content.manage", async ({ db }) => void must(await db.from("job_applications").update({ status }).eq("id", id)));
}

// ---------------------------------------------------------------- Catering requests
const CAT_STATUS = ["new", "contacted", "confirmed", "closed"];
export async function setCateringStatus(id: string, status: string) {
  if (!uuid.safeParse(id).success || !CAT_STATUS.includes(status)) return fail("VALIDATION");
  return adminAction("orders.manage", async ({ db }) => void must(await db.from("catering_requests").update({ status }).eq("id", id)));
}

// ---------------------------------------------------------------- FAQ
export async function saveFaq(id: string | null, form: FormData) {
  const question = i18n(form, "question", 300);
  const answer = i18n(form, "answer", 3000);
  if (!question || !answer) return fail("VALIDATION");
  return adminAction(
    "content.manage",
    async ({ db, businessId }) => {
      const row = { business_id: businessId, question, answer, sort_order: int(form, "sort_order") ?? 0, is_active: bool(form, "is_active") };
      if (id) must(await db.from("faq_items").update(row).eq("id", id));
      else must(await db.from("faq_items").insert(row));
    },
    PUBLIC,
  );
}

export async function deleteFaq(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("content.manage", async ({ db }) => void must(await db.from("faq_items").delete().eq("id", id)), PUBLIC);
}
