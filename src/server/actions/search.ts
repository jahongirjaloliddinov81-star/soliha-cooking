"use server";

import { z } from "zod";
import { getProducts } from "@/server/catalog";

/** Live search suggestions (name match in Uzbek or Russian). */
export async function searchSuggestions(q: string) {
  const term = z.string().trim().min(2).max(60).safeParse(q);
  if (!term.success) return [];
  const list = await getProducts({ q: term.data, limit: 6 });
  return list.map((p) => ({ slug: p.slug, name: p.name, image: p.images[0]?.storage_path ?? null }));
}
