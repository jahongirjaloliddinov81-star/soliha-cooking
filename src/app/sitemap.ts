import type { MetadataRoute } from "next";
import { localeUrl } from "@/lib/seo";
import { createClient } from "@/lib/supabase/server";
import { getBusiness } from "@/server/business";

export const dynamic = "force-dynamic";

const STATIC = ["/", "/menu", "/cafe-menu", "/custom-cake", "/reservation", "/gallery", "/about", "/contact", "/news", "/locations", "/catering", "/careers", "/faq", "/legal/privacy", "/legal/terms"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entry = (path: string, lastModified?: string): MetadataRoute.Sitemap[number] => ({
    url: localeUrl(path, "uz"),
    lastModified: lastModified ? new Date(lastModified) : undefined,
    alternates: { languages: { uz: localeUrl(path, "uz"), ru: localeUrl(path, "ru") } },
  });
  const out = STATIC.map((p) => entry(p));
  try {
    const business = await getBusiness();
    if (business) {
      const db = await createClient();
      const { data } = await db.from("products").select("slug, updated_at").eq("business_id", business.id).eq("is_active", true).limit(1000);
      for (const p of data ?? []) out.push(entry(`/product/${p.slug}`, p.updated_at));
      const { data: news } = await db.from("news_posts").select("slug, updated_at").eq("business_id", business.id).limit(500);
      for (const n of news ?? []) out.push(entry(`/news/${n.slug}`, n.updated_at));
    }
  } catch {
    /* sitemap still lists static pages if the database is unreachable */
  }
  return out;
}
