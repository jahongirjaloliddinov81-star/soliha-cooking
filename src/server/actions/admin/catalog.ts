"use server";

import { z } from "zod";
import { fail } from "@/lib/errors";
import { adminAction, bool, i18n, int, must, slugify, str } from "@/server/admin/form";
import { verifyReceipt, type UploadReceipt } from "@/server/uploads";

const uuid = z.uuid();
const ALLERGENS = ["gluten", "milk", "eggs", "nuts", "peanuts", "soy", "sesame", "fish"];

// ---------------------------------------------------------------- categories
export async function saveCategory(id: string | null, form: FormData) {
  if (id && !uuid.safeParse(id).success) return fail("VALIDATION");
  const name = i18n(form, "name", 120);
  if (!name) return fail("VALIDATION", { name: "required" });
  return adminAction("catalog.manage", async ({ db, businessId }) => {
    const row = {
      business_id: businessId,
      name,
      description: i18n(form, "description", 500),
      slug: slugify(str(form, "slug", 80) ?? name.uz),
      image_path: str(form, "image_path", 500),
      is_active: bool(form, "is_active"),
      show_in_shop: bool(form, "show_in_shop"),
      show_in_cafe_menu: bool(form, "show_in_cafe_menu"),
    };
    if (id) must(await db.from("categories").update(row).eq("id", id));
    else {
      const { count } = await db.from("categories").select("id", { count: "exact", head: true }).eq("business_id", businessId);
      must(await db.from("categories").insert({ ...row, sort_order: ((count ?? 0) + 1) * 10 }));
    }
  });
}

export async function moveCategory(id: string, dir: -1 | 1) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("catalog.manage", async ({ db, businessId }) => {
    const list = must(await db.from("categories").select("id, sort_order").eq("business_id", businessId).order("sort_order"));
    const i = list.findIndex((c) => c.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    const reordered = [...list];
    [reordered[i], reordered[j]] = [reordered[j], reordered[i]];
    for (const [k, c] of reordered.entries()) {
      if (c.sort_order !== (k + 1) * 10) must(await db.from("categories").update({ sort_order: (k + 1) * 10 }).eq("id", c.id));
    }
  });
}

export async function deleteCategory(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("catalog.manage", async ({ db }) => void must(await db.from("categories").delete().eq("id", id)));
}

// ---------------------------------------------------------------- products
export async function saveProduct(id: string | null, form: FormData): Promise<import("@/lib/errors").ActionResult<{ id: string }>> {
  if (id && !uuid.safeParse(id).success) return fail("VALIDATION");
  const name = i18n(form, "name", 160);
  const price = int(form, "price");
  if (!name || price == null || price < 0) return fail("VALIDATION", { ...(name ? {} : { name: "required" }), ...(price == null ? { price: "required" } : {}) });
  const discount = int(form, "discount_price");
  if (discount != null && discount >= price) return fail("VALIDATION", { discount_price: "invalid" });
  const trackStock = bool(form, "track_stock");
  const stock = int(form, "stock_quantity");
  const weightKg = Number(String(form.get("weight_kg") ?? "").replace(",", "."));
  return adminAction("catalog.manage", async ({ db, businessId }) => {
    const row = {
      business_id: businessId,
      category_id: str(form, "category_id", 40),
      name,
      slug: slugify(str(form, "slug", 120) ?? name.uz),
      short_description: i18n(form, "short_description", 300),
      description: i18n(form, "description", 3000),
      price,
      discount_price: discount,
      weight_grams: Number.isFinite(weightKg) && weightKg > 0 ? Math.round(weightKg * 1000) : null,
      portions: int(form, "portions"),
      ingredients: i18n(form, "ingredients", 1000),
      allergens: form.getAll("allergens").map(String).filter((a) => ALLERGENS.includes(a)),
      storage_info: i18n(form, "storage_info", 500),
      prep_time_minutes: int(form, "prep_time_minutes"),
      tags: String(form.get("tags") ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 12),
      is_available: bool(form, "is_available"),
      track_stock: trackStock,
      stock_quantity: trackStock ? (stock ?? 0) : stock,
      is_featured: bool(form, "is_featured"),
      is_new: bool(form, "is_new"),
      is_active: bool(form, "is_active"),
      is_orderable_online: bool(form, "is_orderable_online"),
      show_in_cafe_menu: bool(form, "show_in_cafe_menu"),
      sort_order: int(form, "sort_order") ?? 0,
    };
    let productId = id;
    if (id) must(await db.from("products").update(row).eq("id", id));
    else productId = must(await db.from("products").insert(row).select("id").single()).id;

    // Variants (sizes / weights): replace with the submitted list, keeping ids where given
    const raw = String(form.get("variants") ?? "[]");
    const parsed = z
      .array(z.object({ id: z.string().optional(), name_uz: z.string().min(1).max(80), name_ru: z.string().max(80).optional(), weight_kg: z.string().optional(), portions: z.string().optional(), price: z.coerce.number().int().min(0), discount_price: z.string().optional(), is_available: z.boolean() }))
      .max(20)
      .safeParse(JSON.parse(raw));
    if (!parsed.success) throw new Error("VALIDATION");
    const existing = must(await db.from("product_variants").select("id").eq("product_id", productId!));
    const keep = new Set(parsed.data.map((v) => v.id).filter(Boolean));
    const remove = existing.filter((e) => !keep.has(e.id)).map((e) => e.id);
    if (remove.length) must(await db.from("product_variants").delete().in("id", remove));
    for (const [k, v] of parsed.data.entries()) {
      const d = v.discount_price ? Number(v.discount_price) : null;
      const w = v.weight_kg ? Number(v.weight_kg.replace(",", ".")) : null;
      const vr = {
        product_id: productId!,
        name: v.name_ru ? { uz: v.name_uz, ru: v.name_ru } : { uz: v.name_uz },
        weight_grams: w && w > 0 ? Math.round(w * 1000) : null,
        portions: v.portions ? Number(v.portions) || null : null,
        price: v.price,
        discount_price: d != null && d < v.price ? d : null,
        is_available: v.is_available,
        sort_order: k + 1,
      };
      if (v.id && existing.some((e) => e.id === v.id)) must(await db.from("product_variants").update(vr).eq("id", v.id));
      else must(await db.from("product_variants").insert(vr));
    }
    return { id: productId! };
  });
}

export async function deleteProduct(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("catalog.manage", async ({ db }) => void must(await db.from("products").delete().eq("id", id)));
}

export async function addProductImages(productId: string, receipts: UploadReceipt[]) {
  if (!uuid.safeParse(productId).success || !receipts.every((r) => r.bucket === "product-images" && verifyReceipt(r))) return fail("INVALID_FILE");
  return adminAction("catalog.manage", async ({ db }) => {
    const { count } = await db.from("product_images").select("id", { count: "exact", head: true }).eq("product_id", productId);
    must(await db.from("product_images").insert(receipts.map((r, i) => ({ product_id: productId, storage_path: r.path, sort_order: (count ?? 0) + i + 1 }))));
  });
}

export async function deleteProductImage(imageId: string) {
  if (!uuid.safeParse(imageId).success) return fail("VALIDATION");
  return adminAction("catalog.manage", async ({ db }) => {
    const img = must(await db.from("product_images").select("storage_path").eq("id", imageId).single());
    must(await db.from("product_images").delete().eq("id", imageId));
    if (!/^https?:/.test(img.storage_path)) await db.storage.from("product-images").remove([img.storage_path]);
  });
}

export async function makeCoverImage(productId: string, imageId: string) {
  if (!uuid.safeParse(productId).success || !uuid.safeParse(imageId).success) return fail("VALIDATION");
  return adminAction("catalog.manage", async ({ db }) => {
    const imgs = must(await db.from("product_images").select("id").eq("product_id", productId).order("sort_order"));
    const ordered = [imageId, ...imgs.map((i) => i.id).filter((i) => i !== imageId)];
    for (const [k, i] of ordered.entries()) must(await db.from("product_images").update({ sort_order: k + 1 }).eq("id", i));
  });
}

// ---------------------------------------------------------------- reviews
export async function moderateReview(id: string, status: "approved" | "rejected" | "delete") {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("reviews.moderate", async ({ db, userId }) => {
    if (status === "delete") must(await db.from("reviews").delete().eq("id", id));
    else must(await db.from("reviews").update({ status, moderated_by: userId, moderated_at: new Date().toISOString() }).eq("id", id));
  });
}

// ---------------------------------------------------------------- gallery
export async function addGalleryImages(receipts: UploadReceipt[], albumId: string | null) {
  if (!receipts.every((r) => r.bucket === "gallery" && verifyReceipt(r)) || (albumId && !uuid.safeParse(albumId).success)) return fail("INVALID_FILE");
  return adminAction("gallery.manage", async ({ db, businessId }) => {
    const { count } = await db.from("gallery_images").select("id", { count: "exact", head: true }).eq("business_id", businessId);
    must(await db.from("gallery_images").insert(receipts.map((r, i) => ({ business_id: businessId, album_id: albumId, storage_path: r.path, sort_order: (count ?? 0) + i + 1 }))));
  });
}

export async function updateGalleryImage(id: string, form: FormData) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("gallery.manage", async ({ db }) => {
    must(await db.from("gallery_images").update({ caption: i18n(form, "caption", 200), album_id: str(form, "album_id", 40), show_on_home: bool(form, "show_on_home"), sort_order: int(form, "sort_order") ?? 0 }).eq("id", id));
  });
}

export async function deleteGalleryImage(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("gallery.manage", async ({ db }) => {
    const img = must(await db.from("gallery_images").select("storage_path").eq("id", id).single());
    must(await db.from("gallery_images").delete().eq("id", id));
    if (!/^https?:/.test(img.storage_path)) await db.storage.from("gallery").remove([img.storage_path]);
  });
}

export async function saveAlbum(id: string | null, form: FormData) {
  const title = i18n(form, "title", 80);
  if (!title) return fail("VALIDATION");
  return adminAction("gallery.manage", async ({ db, businessId }) => {
    const row = { business_id: businessId, title, slug: slugify(str(form, "slug", 60) ?? title.uz), is_active: true };
    if (id) must(await db.from("gallery_albums").update(row).eq("id", id));
    else must(await db.from("gallery_albums").insert(row));
  });
}

export async function deleteAlbum(id: string) {
  if (!uuid.safeParse(id).success) return fail("VALIDATION");
  return adminAction("gallery.manage", async ({ db }) => void must(await db.from("gallery_albums").delete().eq("id", id)));
}
