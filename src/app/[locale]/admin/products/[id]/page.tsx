import { notFound } from "next/navigation";
import { DemoTag, PageHeader } from "@/features/admin/bits";
import { ProductForm, ProductImages, type ProductRow } from "@/features/admin/product-form";
import { AdminCard } from "@/features/admin/ui";
import { Link } from "@/i18n/navigation";
import { imageUrl } from "@/lib/images";
import { tr, type I18nText } from "@/lib/i18n/text";
import { staffPage } from "@/server/admin/page";

export default async function EditProductPage({ params }: PageProps<"/[locale]/admin/products/[id]">) {
  const { locale, db, business, t } = await staffPage(params, "catalog.manage", "/admin/products");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: p } = await db.from("products").select("*").eq("id", id).eq("business_id", business.id).maybeSingle();
  if (!p) notFound();
  const [cats, variants, images] = await Promise.all([
    db.from("categories").select("id, name").eq("business_id", business.id).order("sort_order"),
    db.from("product_variants").select("*").eq("product_id", id).order("sort_order"),
    db.from("product_images").select("id, storage_path").eq("product_id", id).order("sort_order"),
  ]);
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title={tr(p.name as I18nText, locale)}
        subtitle={<DemoTag show={p.is_demo} label={t("demo")} />}
        actions={<>
          <Link href={`/product/${p.slug}`} target="_blank" className="inline-flex h-11 items-center rounded-pill border border-chocolate-900/15 bg-white px-5 text-sm font-semibold">{t("viewOnSite")}</Link>
          <Link href="/admin/products" className="inline-flex h-11 items-center rounded-pill px-4 text-sm">← {t("products")}</Link>
        </>}
      />
      <AdminCard title={t("photos")}>
        <ProductImages productId={p.id} images={(images.data ?? []).map((i) => ({ id: i.id, url: imageUrl(i.storage_path) }))} />
      </AdminCard>
      <ProductForm product={p as ProductRow} variants={variants.data ?? []} categories={(cats.data ?? []).map((c) => ({ id: c.id, name: tr(c.name as I18nText, locale) }))} />
    </div>
  );
}
