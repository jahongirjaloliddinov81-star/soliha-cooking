import "server-only";
import type { I18nText } from "@/lib/i18n/text";
import { createClient } from "@/lib/supabase/server";
import { getBusiness } from "@/server/business";

export type NewsKind = "deal" | "news" | "blog";
export type NewsPost = { id: string; kind: NewsKind; slug: string; title: I18nText; excerpt: I18nText | null; body: I18nText | null; image_path: string | null; published_at: string };
export type Branch = { id: string; name: I18nText; address: I18nText; phone: string | null; opens_at: string | null; closes_at: string | null; latitude: number | null; longitude: number | null; map_url: string | null };
export type Vacancy = { id: string; title: I18nText; description: I18nText | null; requirements: I18nText | null; schedule: I18nText | null };
export type Faq = { id: string; question: I18nText; answer: I18nText };

async function scope() {
  const business = await getBusiness();
  return business ? { id: business.id, db: await createClient() } : null;
}

export async function getNews(kind?: NewsKind, limit = 30): Promise<NewsPost[]> {
  const s = await scope();
  if (!s) return [];
  let q = s.db.from("news_posts").select("id, kind, slug, title, excerpt, body, image_path, published_at").eq("business_id", s.id).order("published_at", { ascending: false }).limit(limit);
  if (kind) q = q.eq("kind", kind);
  const { data } = await q;
  return (data ?? []) as NewsPost[];
}

export async function getNewsPost(slug: string): Promise<NewsPost | null> {
  const s = await scope();
  if (!s) return null;
  const { data } = await s.db.from("news_posts").select("id, kind, slug, title, excerpt, body, image_path, published_at").eq("business_id", s.id).eq("slug", slug).maybeSingle();
  return (data as NewsPost) ?? null;
}

export async function getBranches(): Promise<Branch[]> {
  const s = await scope();
  if (!s) return [];
  const { data } = await s.db.from("branches").select("id, name, address, phone, opens_at, closes_at, latitude, longitude, map_url").eq("business_id", s.id).order("sort_order");
  return ((data ?? []) as Branch[]).map((b) => ({ ...b, latitude: b.latitude == null ? null : Number(b.latitude), longitude: b.longitude == null ? null : Number(b.longitude) }));
}

export async function getVacancies(): Promise<Vacancy[]> {
  const s = await scope();
  if (!s) return [];
  const { data } = await s.db.from("vacancies").select("id, title, description, requirements, schedule").eq("business_id", s.id).order("sort_order");
  return (data ?? []) as Vacancy[];
}

export async function getFaq(): Promise<Faq[]> {
  const s = await scope();
  if (!s) return [];
  const { data } = await s.db.from("faq_items").select("id, question, answer").eq("business_id", s.id).order("sort_order");
  return (data ?? []) as Faq[];
}
