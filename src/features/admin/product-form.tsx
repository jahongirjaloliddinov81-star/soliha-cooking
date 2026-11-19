"use client";

import { Plus, Star, Trash2 } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ImageUploader } from "@/components/ui/image-uploader";
import { Input, Label } from "@/components/ui/primitives";
import { useRouter } from "@/i18n/navigation";
import { MAX_IMAGE_BYTES } from "@/lib/images";
import type { I18nText } from "@/lib/i18n/text";
import type { Receipt } from "@/lib/upload-client";
import { addProductImages, deleteProductImage, makeCoverImage, saveProduct } from "@/server/actions/admin/catalog";
import { I18nField, Toggle } from "./ui";

const ALLERGENS = ["gluten", "milk", "eggs", "nuts", "peanuts", "soy", "sesame", "fish"] as const;

export type ProductRow = {
  id: string; category_id: string | null; slug: string; name: I18nText; short_description: I18nText | null; description: I18nText | null;
  price: number; discount_price: number | null; weight_grams: number | null; portions: number | null; ingredients: I18nText | null;
  allergens: string[]; storage_info: I18nText | null; prep_time_minutes: number | null; tags: string[];
  is_available: boolean; track_stock: boolean; stock_quantity: number | null; is_featured: boolean; is_new: boolean; is_active: boolean;
  is_orderable_online: boolean; show_in_cafe_menu: boolean; sort_order: number;
};
type Variant = { id?: string; name_uz: string; name_ru?: string; weight_kg?: string; portions?: string; price: number; discount_price?: string; is_available: boolean };
type VariantRow = { id: string; name: I18nText; weight_grams: number | null; portions: number | null; price: number; discount_price: number | null; is_available: boolean };

export function ProductForm({ product, variants, categories }: { product?: ProductRow; variants: VariantRow[]; categories: { id: string; name: string }[] }) {
  const t = useTranslations("a");
  const ta = useTranslations("allergens");
  const te = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [vs, setVs] = useState<Variant[]>(() =>
    variants.map((v) => ({ id: v.id, name_uz: v.name.uz, name_ru: v.name.ru ?? "", weight_kg: v.weight_grams ? String(v.weight_grams / 1000) : "", portions: v.portions ? String(v.portions) : "", price: v.price, discount_price: v.discount_price ? String(v.discount_price) : "", is_available: v.is_available })),
  );
  const p = product;
  const upd = (i: number, patch: Partial<Variant>) => setVs((list) => list.map((v, k) => (k === i ? { ...v, ...patch } : v)));

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.set("variants", JSON.stringify(vs.filter((v) => v.name_uz.trim())));
        start(async () => {
          const r = await saveProduct(p?.id ?? null, fd);
          if (!r.ok) {
            toast.error(`${te(r.error === "GENERIC" ? "generic" : r.error)}${r.fields ? ` (${Object.keys(r.fields).join(", ")})` : ""}`);
            return;
          }
          toast.success(t("saved"));
          if (!p && r.data) router.replace(`/admin/products/${r.data.id}`);
          else router.refresh();
        });
      }}
    >
      <fieldset disabled={pending} className="space-y-6">
        <section className="space-y-4 rounded-2xl border border-border bg-white p-5 shadow-soft">
          <I18nField name="name" label={t("name")} value={p?.name} required maxLength={160} />
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="category_id">{t("category")}</Label>
              <select id="category_id" name="category_id" defaultValue={p?.category_id ?? ""} className="h-11 w-full rounded-xl border border-border bg-white px-3 text-sm">
                <option value="">—</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><Label htmlFor="slug">{t("slug")}</Label><Input id="slug" name="slug" defaultValue={p?.slug} placeholder={t("slugAuto")} pattern="[a-z0-9-]*" /></div>
            <div><Label htmlFor="sort_order">{t("sortOrder")}</Label><Input id="sort_order" name="sort_order" type="number" defaultValue={p?.sort_order ?? 0} /></div>
          </div>
          <I18nField name="short_description" label={t("shortDescription")} value={p?.short_description} maxLength={300} />
          <I18nField name="description" label={t("description")} value={p?.description} multiline maxLength={3000} />
        </section>

        <section className="space-y-4 rounded-2xl border border-border bg-white p-5 shadow-soft">
          <h2 className="text-lg font-semibold">{t("priceAndSize")}</h2>
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <div className="lg:col-span-2"><Label htmlFor="price">{t("price")} (UZS) *</Label><Input id="price" name="price" inputMode="numeric" required defaultValue={p?.price ?? ""} /></div>
            <div className="lg:col-span-2"><Label htmlFor="discount_price">{t("discountPrice")}</Label><Input id="discount_price" name="discount_price" inputMode="numeric" defaultValue={p?.discount_price ?? ""} /></div>
            <div><Label htmlFor="weight_kg">{t("weightKg")}</Label><Input id="weight_kg" name="weight_kg" inputMode="decimal" defaultValue={p?.weight_grams ? p.weight_grams / 1000 : ""} /></div>
            <div><Label htmlFor="portions">{t("portions")}</Label><Input id="portions" name="portions" type="number" min={1} defaultValue={p?.portions ?? ""} /></div>
            <div><Label htmlFor="prep_time_minutes">{t("prepMinutes")}</Label><Input id="prep_time_minutes" name="prep_time_minutes" type="number" min={0} defaultValue={p?.prep_time_minutes ?? ""} /></div>
            <div><Label htmlFor="stock_quantity">{t("stock")}</Label><Input id="stock_quantity" name="stock_quantity" type="number" min={0} defaultValue={p?.stock_quantity ?? ""} /></div>
            <div className="sm:col-span-3 lg:col-span-4"><Label htmlFor="tags">{t("tags")}</Label><Input id="tags" name="tags" defaultValue={p?.tags.join(", ")} placeholder="tug'ilgan kun, shokolad" /></div>
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold">{t("variants")}</p>
            <p className="mb-3 text-xs text-muted">{t("variantsHint")}</p>
            <div className="space-y-2">
              {vs.map((v, i) => (
                <div key={v.id ?? `n${i}`} className="grid grid-cols-2 items-end gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1.4fr_1.4fr_.7fr_.7fr_1fr_1fr_auto_auto]">
                  <Input aria-label={`${t("name")} UZ`} placeholder={`${t("name")} UZ`} value={v.name_uz} onChange={(e) => upd(i, { name_uz: e.target.value })} required />
                  <Input aria-label={`${t("name")} RU`} placeholder={`${t("name")} RU`} value={v.name_ru} onChange={(e) => upd(i, { name_ru: e.target.value })} />
                  <Input aria-label={t("weightKg")} placeholder={t("weightKg")} value={v.weight_kg} onChange={(e) => upd(i, { weight_kg: e.target.value })} />
                  <Input aria-label={t("portions")} placeholder={t("portions")} value={v.portions} onChange={(e) => upd(i, { portions: e.target.value })} />
                  <Input aria-label={t("price")} placeholder={t("price")} inputMode="numeric" value={v.price || ""} onChange={(e) => upd(i, { price: Number(e.target.value.replace(/\D/g, "")) || 0 })} required />
                  <Input aria-label={t("discountPrice")} placeholder={t("discountPrice")} inputMode="numeric" value={v.discount_price} onChange={(e) => upd(i, { discount_price: e.target.value.replace(/\D/g, "") })} />
                  <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={v.is_available} onChange={(e) => upd(i, { is_available: e.target.checked })} />{t("available")}</label>
                  <button type="button" onClick={() => setVs((l) => l.filter((_, k) => k !== i))} className="rounded-lg p-2 text-burgundy-700 hover:bg-burgundy-50" aria-label={t("delete")}><Trash2 className="size-4" /></button>
                </div>
              ))}
            </div>
            <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setVs((l) => [...l, { name_uz: "", price: 0, is_available: true }])}>
              <Plus className="size-4" /> {t("addVariant")}
            </Button>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-border bg-white p-5 shadow-soft">
          <h2 className="text-lg font-semibold">{t("composition")}</h2>
          <I18nField name="ingredients" label={t("ingredients")} value={p?.ingredients} multiline maxLength={1000} />
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">{t("allergens")}</legend>
            <div className="flex flex-wrap gap-3">
              {ALLERGENS.map((a) => (
                <label key={a} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm">
                  <input type="checkbox" name="allergens" value={a} defaultChecked={p?.allergens.includes(a)} /> {ta(a)}
                </label>
              ))}
            </div>
          </fieldset>
          <I18nField name="storage_info" label={t("storageInfo")} value={p?.storage_info} maxLength={500} />
        </section>

        <section className="grid gap-3 rounded-2xl border border-border bg-white p-5 shadow-soft sm:grid-cols-2 lg:grid-cols-4">
          <Toggle name="is_active" label={t("active")} hint={t("activeHint")} defaultChecked={p?.is_active ?? true} />
          <Toggle name="is_available" label={t("available")} hint={t("availableHint")} defaultChecked={p?.is_available ?? true} />
          <Toggle name="is_orderable_online" label={t("orderableOnline")} defaultChecked={p?.is_orderable_online ?? true} />
          <Toggle name="show_in_cafe_menu" label={t("showInCafeMenu")} defaultChecked={p?.show_in_cafe_menu ?? false} />
          <Toggle name="is_featured" label={t("featured")} hint={t("featuredHint")} defaultChecked={p?.is_featured} />
          <Toggle name="is_new" label={t("isNew")} defaultChecked={p?.is_new} />
          <Toggle name="track_stock" label={t("trackStock")} hint={t("trackStockHint")} defaultChecked={p?.track_stock} />
        </section>

        <div className="sticky bottom-4 flex justify-end">
          <Button type="submit" size="lg" loading={pending}>{p ? t("save") : t("createProduct")}</Button>
        </div>
      </fieldset>
    </form>
  );
}

export function ProductImages({ productId, images }: { productId: string; images: { id: string; url: string | null }[] }) {
  const t = useTranslations("a");
  const te = useTranslations("errors");
  const router = useRouter();
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [key, setKey] = useState(0);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) toast.error(te((r.error === "GENERIC" ? "generic" : r.error) as never));
      else { toast.success(t("saved")); router.refresh(); }
    });

  return (
    <div className="space-y-4">
      {images.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {images.map((img, i) => (
            <li key={img.id} className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-ivory">
              {img.url && <Image src={img.url} alt="" fill sizes="200px" className="object-cover" />}
              {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-bold uppercase text-chocolate-900">{t("cover")}</span>}
              <div className="absolute inset-x-2 bottom-2 flex justify-end gap-1">
                {i > 0 && <button type="button" disabled={pending} onClick={() => run(() => makeCoverImage(productId, img.id))} className="rounded-lg bg-white/90 p-2 hover:bg-white" aria-label={t("makeCover")}><Star className="size-4" /></button>}
                <button type="button" disabled={pending} onClick={() => window.confirm(t("confirmDelete")) && run(() => deleteProductImage(img.id))} className="rounded-lg bg-white/90 p-2 text-burgundy-700 hover:bg-white" aria-label={t("delete")}><Trash2 className="size-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ImageUploader key={key} bucket="product-images" max={8} maxBytes={MAX_IMAGE_BYTES} accept="image/jpeg,image/png,image/webp,image/avif" onChange={setReceipts} label={t("uploadPhotos")} />
      {receipts.length > 0 && (
        <Button type="button" loading={pending} onClick={() => run(async () => { const r = await addProductImages(productId, receipts); if (r.ok) { setReceipts([]); setKey((k) => k + 1); } return r; })}>
          {t("attachPhotos", { n: receipts.length })}
        </Button>
      )}
    </div>
  );
}
