import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { DemoTag, PageHeader } from "@/features/admin/bits";
import { ImageField } from "@/features/admin/image-field";
import { ActionButton, ActionForm, AdminCard, I18nField, Toggle } from "@/features/admin/ui";
import { imageUrl } from "@/lib/images";
import { tr, type I18nText } from "@/lib/i18n/text";
import { deleteCategory, moveCategory, saveCategory } from "@/server/actions/admin/catalog";
import { staffPage } from "@/server/admin/page";

type Cat = { id: string; slug: string; name: I18nText; description: I18nText | null; image_path: string | null; is_active: boolean; show_in_shop: boolean; show_in_cafe_menu: boolean; is_demo: boolean };

function CategoryFields({ c, t }: { c?: Cat; t: (k: string) => string }) {
  return (
    <div className="space-y-4">
      <I18nField name="name" label={t("name")} value={c?.name} required maxLength={120} />
      <I18nField name="description" label={t("description")} value={c?.description} maxLength={500} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div><Label htmlFor={`slug-${c?.id ?? "new"}`}>{t("slug")}</Label><Input id={`slug-${c?.id ?? "new"}`} name="slug" defaultValue={c?.slug} placeholder={t("slugAuto")} /></div>
        <ImageField name="image_path" bucket="product-images" value={c?.image_path} label={t("image")} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Toggle name="is_active" label={t("active")} defaultChecked={c?.is_active ?? true} />
        <Toggle name="show_in_shop" label={t("showInShop")} defaultChecked={c?.show_in_shop ?? true} />
        <Toggle name="show_in_cafe_menu" label={t("showInCafeMenu")} defaultChecked={c?.show_in_cafe_menu ?? false} />
      </div>
    </div>
  );
}

export default async function AdminCategoriesPage({ params }: PageProps<"/[locale]/admin/categories">) {
  const { locale, db, business, t } = await staffPage(params, "catalog.manage", "/admin/categories");
  const { data } = await db.from("categories").select("*, products(count)").eq("business_id", business.id).order("sort_order");
  const tt = t as unknown as (k: string) => string;
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("categories")} subtitle={t("categoriesHint")} />
      <AdminCard title={t("addCategory")}>
        <ActionForm action={saveCategory.bind(null, null)} success={t("saved")} resetOnSuccess className="space-y-4">
          <CategoryFields t={tt} />
          <Button type="submit">{t("addCategory")}</Button>
        </ActionForm>
      </AdminCard>

      <ul className="space-y-3">
        {(data as (Cat & { products: { count: number }[] })[] | null)?.map((c, i, all) => (
          <li key={c.id} className="rounded-2xl border border-border bg-white shadow-soft">
            <details>
              <summary className="flex cursor-pointer list-none items-center gap-4 p-4">
                {c.image_path ? <img src={imageUrl(c.image_path) ?? ""} alt="" className="size-12 rounded-lg object-cover" /> : <div className="size-12 rounded-lg bg-ivory" />}
                <span className="flex-1">
                  <span className="font-semibold">{tr(c.name, locale)}</span>
                  <DemoTag show={c.is_demo} label={t("demo")} />
                  <span className="block text-xs text-muted">/{c.slug} · {t("productsN", { n: c.products?.[0]?.count ?? 0 })}{!c.is_active && ` · ${t("inactive")}`}</span>
                </span>
                <span className="flex gap-1">
                  {i > 0 && <ActionButton size="icon" variant="ghost" aria-label={t("moveUp")} action={moveCategory.bind(null, c.id, -1)}><ArrowUp className="size-4" /></ActionButton>}
                  {i < all.length - 1 && <ActionButton size="icon" variant="ghost" aria-label={t("moveDown")} action={moveCategory.bind(null, c.id, 1)}><ArrowDown className="size-4" /></ActionButton>}
                </span>
              </summary>
              <div className="border-t border-border p-4">
                <ActionForm action={saveCategory.bind(null, c.id)} success={t("saved")} className="space-y-4">
                  <CategoryFields c={c} t={tt} />
                  <div className="flex gap-2">
                    <Button type="submit">{t("save")}</Button>
                  </div>
                </ActionForm>
                <div className="mt-3 border-t border-border pt-3">
                  <ActionButton variant="ghost" className="text-burgundy-700" action={deleteCategory.bind(null, c.id)} confirm={t("confirmDeleteCategory")} success={t("deleted")}>{t("delete")}</ActionButton>
                </div>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
