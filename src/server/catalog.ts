import "server-only";
import { cache } from "react";
import type { I18nText } from "@/lib/i18n/text";
import { createClient } from "@/lib/supabase/server";
import { getBusiness } from "@/server/business";

export type Category = {
  id: string;
  slug: string;
  name: I18nText;
  description: I18nText | null;
  image_path: string | null;
  sort_order: number;
  show_in_cafe_menu: boolean;
  is_demo: boolean;
};

export type Variant = {
  id: string;
  name: I18nText;
  weight_grams: number | null;
  portions: number | null;
  price: number;
  discount_price: number | null;
  is_available: boolean;
  sort_order: number;
};

export type ProductImage = { id: string; storage_path: string; alt: I18nText | null; sort_order: number };

export type Product = {
  id: string;
  slug: string;
  category_id: string | null;
  name: I18nText;
  short_description: I18nText | null;
  description: I18nText | null;
  price: number;
  discount_price: number | null;
  weight_grams: number | null;
  portions: number | null;
  ingredients: I18nText | null;
  allergens: string[];
  storage_info: I18nText | null;
  prep_time_minutes: number | null;
  tags: string[];
  is_available: boolean;
  track_stock: boolean;
  stock_quantity: number | null;
  is_featured: boolean;
  is_new: boolean;
  is_orderable_online: boolean;
  show_in_cafe_menu: boolean;
  rating_avg: number | null;
  rating_count: number;
  sold_count: number;
  is_demo: boolean;
  created_at: string;
  images: ProductImage[];
  variants: Variant[];
  category?: { slug: string; name: I18nText } | null;
};

const PRODUCT_SELECT =
  "id, slug, category_id, name, short_description, description, price, discount_price, weight_grams, portions, ingredients, allergens, storage_info, prep_time_minutes, tags, is_available, track_stock, stock_quantity, is_featured, is_new, is_orderable_online, show_in_cafe_menu, rating_avg, rating_count, sold_count, is_demo, created_at, images:product_images(id, storage_path, alt, sort_order), variants:product_variants(id, name, weight_grams, portions, price, discount_price, is_available, sort_order), category:categories(slug, name)";

function normalize(p: Product): Product {
  return {
    ...p,
    images: [...(p.images ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    variants: [...(p.variants ?? [])].sort((a, b) => a.sort_order - b.sort_order),
  };
}

/** Lowest current price of a product (variant prices win when present). */
export function displayPrice(p: Pick<Product, "price" | "discount_price" | "variants">) {
  const options = p.variants.filter((v) => v.is_available);
  if (options.length) {
    const best = options.reduce((m, v) => ((v.discount_price ?? v.price) < (m.discount_price ?? m.price) ? v : m));
    return { price: best.price, current: best.discount_price ?? best.price, from: options.length > 1 };
  }
  return { price: p.price, current: p.discount_price ?? p.price, from: false };
}

export const getCategories = cache(async (opts: { cafe?: boolean } = {}): Promise<Category[]> => {
  const business = await getBusiness();
  if (!business) return [];
  const supabase = await createClient();
  let q = supabase
    .from("categories")
    .select("id, slug, name, description, image_path, sort_order, show_in_cafe_menu, is_demo")
    .eq("business_id", business.id)
    .eq("is_active", true)
    .order("sort_order");
  q = opts.cafe ? q.eq("show_in_cafe_menu", true) : q.eq("show_in_shop", true);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data as Category[];
});

export type ProductFilters = {
  q?: string;
  category?: string;
  min?: number;
  max?: number;
  sort?: "popular" | "new" | "price_asc" | "price_desc" | "rating";
  available?: boolean;
  discounted?: boolean;
  isNew?: boolean;
  featured?: boolean;
  cafe?: boolean;
  limit?: number;
};

export async function getProducts(f: ProductFilters = {}): Promise<Product[]> {
  const business = await getBusiness();
  if (!business) return [];
  const supabase = await createClient();
  let q = supabase.from("products").select(PRODUCT_SELECT).eq("business_id", business.id).eq("is_active", true);

  if (f.q) {
    const term = f.q.replace(/[%_,()]/g, " ").trim().slice(0, 60);
    if (term) q = q.or(`name->>uz.ilike.%${term}%,name->>ru.ilike.%${term}%`);
  }
  if (f.category) {
    const cats = await getCategories({ cafe: f.cafe });
    const cat = cats.find((c) => c.slug === f.category);
    if (!cat) return [];
    q = q.eq("category_id", cat.id);
  }
  if (f.cafe) q = q.eq("show_in_cafe_menu", true);
  if (f.available) q = q.eq("is_available", true);
  if (f.isNew) q = q.eq("is_new", true);
  if (f.featured) q = q.eq("is_featured", true);

  switch (f.sort) {
    case "new": q = q.order("created_at", { ascending: false }); break;
    case "price_asc": q = q.order("price", { ascending: true }); break;
    case "price_desc": q = q.order("price", { ascending: false }); break;
    case "rating": q = q.order("rating_avg", { ascending: false, nullsFirst: false }); break;
    case "popular": q = q.order("sold_count", { ascending: false }); break;
    default: q = q.order("sort_order");
  }
  if (f.limit) q = q.limit(f.limit);

  const { data, error } = await q;
  if (error) throw new Error(error.message);
  let list = (data as unknown as Product[]).map(normalize);

  // Price & discount filters work on the effective (variant-aware) price
  if (f.min != null || f.max != null || f.discounted) {
    list = list.filter((p) => {
      const dp = displayPrice(p);
      if (f.min != null && dp.current < f.min) return false;
      if (f.max != null && dp.current > f.max) return false;
      if (f.discounted && dp.current >= dp.price && !p.variants.some((v) => v.discount_price != null)) return false;
      return true;
    });
  }
  if (f.sort === "price_asc" || f.sort === "price_desc") {
    list.sort((a, b) => (displayPrice(a).current - displayPrice(b).current) * (f.sort === "price_asc" ? 1 : -1));
  }
  return list;
}

export const getProductBySlug = cache(async (slug: string): Promise<Product | null> => {
  const business = await getBusiness();
  if (!business) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .eq("business_id", business.id)
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? normalize(data as unknown as Product) : null;
});

export async function getRelatedProducts(p: Product, limit = 4): Promise<Product[]> {
  const business = await getBusiness();
  if (!business) return [];
  const supabase = await createClient();
  let q = supabase.from("products").select(PRODUCT_SELECT).eq("business_id", business.id).eq("is_active", true).neq("id", p.id);
  if (p.category_id) q = q.eq("category_id", p.category_id);
  const { data } = await q.order("sold_count", { ascending: false }).limit(limit);
  return ((data ?? []) as unknown as Product[]).map(normalize);
}

export type Review = {
  id: string;
  author_name: string;
  rating: number;
  body: string | null;
  created_at: string;
  is_demo: boolean;
  product_id: string | null;
};

export async function getApprovedReviews(opts: { productId?: string; limit?: number } = {}): Promise<Review[]> {
  const business = await getBusiness();
  if (!business) return [];
  const supabase = await createClient();
  let q = supabase
    .from("reviews")
    .select("id, author_name, rating, body, created_at, is_demo, product_id")
    .eq("business_id", business.id)
    .eq("status", "approved")
    .order("created_at", { ascending: false });
  if (opts.productId) q = q.eq("product_id", opts.productId);
  q = q.limit(opts.limit ?? 12);
  const { data } = await q;
  return (data ?? []) as Review[];
}

export type GalleryImage = {
  id: string;
  storage_path: string;
  caption: I18nText | null;
  album_id: string | null;
  is_demo: boolean;
};

export async function getGallery(opts: { homeOnly?: boolean; album?: string } = {}) {
  const business = await getBusiness();
  if (!business) return { albums: [], images: [] as GalleryImage[] };
  const supabase = await createClient();
  const [{ data: albums }, imagesRes] = await Promise.all([
    supabase.from("gallery_albums").select("id, slug, title").eq("business_id", business.id).eq("is_active", true).order("sort_order"),
    (() => {
      let q = supabase
        .from("gallery_images")
        .select("id, storage_path, caption, album_id, is_demo")
        .eq("business_id", business.id)
        .order("sort_order");
      if (opts.homeOnly) q = q.eq("show_on_home", true);
      return q;
    })(),
  ]);
  let images = (imagesRes.data ?? []) as GalleryImage[];
  const albumList = (albums ?? []) as { id: string; slug: string; title: I18nText }[];
  if (opts.album) {
    const a = albumList.find((x) => x.slug === opts.album);
    images = a ? images.filter((i) => i.album_id === a.id) : [];
  }
  return { albums: albumList, images };
}

/** Editable text blocks (Admin → Content). */
export const getContent = cache(async (): Promise<Record<string, I18nText>> => {
  const business = await getBusiness();
  if (!business) return {};
  const supabase = await createClient();
  const { data } = await supabase.from("content_blocks").select("key, value").eq("business_id", business.id);
  return Object.fromEntries((data ?? []).map((r) => [r.key as string, r.value as I18nText]));
});

export type Promotion = {
  id: string;
  title: I18nText;
  subtitle: I18nText | null;
  image_path: string | null;
  link_url: string | null;
  placement: string;
  is_demo: boolean;
};

export async function getPromotions(placement: string): Promise<Promotion[]> {
  const business = await getBusiness();
  if (!business) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("promotions")
    .select("id, title, subtitle, image_path, link_url, placement, is_demo")
    .eq("business_id", business.id)
    .eq("placement", placement)
    .order("sort_order");
  return (data ?? []) as Promotion[];
}

export type DeliveryZone = {
  id: string;
  name: I18nText;
  description: I18nText | null;
  fee: number;
  min_order_amount: number | null;
  free_delivery_threshold: number | null;
  eta_minutes: number;
};

export async function getDeliveryZones(): Promise<DeliveryZone[]> {
  const business = await getBusiness();
  if (!business) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("delivery_zones")
    .select("id, name, description, fee, min_order_amount, free_delivery_threshold, eta_minutes")
    .eq("business_id", business.id)
    .eq("is_active", true)
    .order("sort_order");
  return (data ?? []) as DeliveryZone[];
}
