import { PageHeader } from "@/features/admin/bits";
import { ProductForm } from "@/features/admin/product-form";
import { tr, type I18nText } from "@/lib/i18n/text";
import { staffPage } from "@/server/admin/page";

export default async function NewProductPage({ params }: PageProps<"/[locale]/admin/products/new">) {
  const { locale, db, business, t } = await staffPage(params, "catalog.manage", "/admin/products");
  const { data: cats } = await db.from("categories").select("id, name").eq("business_id", business.id).order("sort_order");
  return (
    <div className="max-w-5xl">
      <PageHeader title={t("addProduct")} subtitle={t("photosAfterCreate")} />
      <ProductForm variants={[]} categories={(cats ?? []).map((c) => ({ id: c.id, name: tr(c.name as I18nText, locale) }))} />
    </div>
  );
}
