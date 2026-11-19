import { DemoTag, FilterBar, FilterField, PageHeader, Pager, Table, Td, fieldCls, qs } from "@/features/admin/bits";
import { Link } from "@/i18n/navigation";
import { imageUrl } from "@/lib/images";
import { formatMoney, tr, type I18nText } from "@/lib/i18n/text";
import { cn } from "@/lib/utils";
import { ActionButton } from "@/features/admin/ui";
import { deleteProduct } from "@/server/actions/admin/catalog";
import { likeSafe, one, pageOf, PAGE_SIZE, staffPage } from "@/server/admin/page";

export default async function AdminProductsPage({ params, searchParams }: PageProps<"/[locale]/admin/products">) {
  const { locale, db, business, t } = await staffPage(params, "catalog.manage", "/admin/products");
  const sp = await searchParams;
  const f = { q: one(sp.q), category: one(sp.category), state: one(sp.state) };
  const { page, from, to } = pageOf(sp);
  const { data: cats } = await db.from("categories").select("id, name").eq("business_id", business.id).order("sort_order");

  let q = db.from("products")
    .select("id, name, slug, price, discount_price, is_active, is_available, is_featured, is_demo, stock_quantity, track_stock, sold_count, category_id, product_images(storage_path, sort_order)")
    .eq("business_id", business.id).order("sort_order").order("created_at", { ascending: false }).range(from, to + 1);
  if (/^[0-9a-f-]{36}$/.test(f.category)) q = q.eq("category_id", f.category);
  if (f.state === "inactive") q = q.eq("is_active", false);
  if (f.state === "unavailable") q = q.eq("is_available", false);
  if (f.state === "demo") q = q.eq("is_demo", true);
  const s = likeSafe(f.q);
  if (s) q = q.or(`name->>uz.ilike.%${s}%,name->>ru.ilike.%${s}%,slug.ilike.%${s}%`);
  const { data } = await q;
  const rows = data?.slice(0, PAGE_SIZE) ?? [];
  const catName = (id: string | null) => tr((cats?.find((c) => c.id === id)?.name ?? null) as I18nText | null, locale) || "—";

  return (
    <div>
      <PageHeader title={t("products")} subtitle={t("productsHint")} actions={<Link href="/admin/products/new" className="inline-flex h-11 items-center rounded-pill bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-primary-hover">+ {t("addProduct")}</Link>} />
      <FilterBar resetHref="/admin/products" applyLabel={t("apply")} resetLabel={t("reset")}>
        <FilterField label={t("search")}><input name="q" defaultValue={f.q} className={cn(fieldCls, "w-56")} /></FilterField>
        <FilterField label={t("category")}>
          <select name="category" defaultValue={f.category} className={fieldCls}>
            <option value="">{t("all")}</option>
            {cats?.map((c) => <option key={c.id} value={c.id}>{tr(c.name as I18nText, locale)}</option>)}
          </select>
        </FilterField>
        <FilterField label={t("status")}>
          <select name="state" defaultValue={f.state} className={fieldCls}>
            <option value="">{t("all")}</option>
            <option value="inactive">{t("inactive")}</option>
            <option value="unavailable">{t("unavailable")}</option>
            <option value="demo">{t("demo")}</option>
          </select>
        </FilterField>
      </FilterBar>
      <Table head={["", t("name"), t("category"), t("price"), t("stock"), t("sold"), t("status"), ""]} empty={!rows.length} emptyText={t("noProducts")}>
        {rows.map((p) => {
          const cover = [...(p.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0];
          const url = imageUrl(cover?.storage_path);
          return (
            <tr key={p.id} className="hover:bg-ivory">
              <Td>{url ? <img src={url} alt="" className="size-12 rounded-lg object-cover" loading="lazy" /> : <div className="size-12 rounded-lg bg-ivory" />}</Td>
              <Td><Link href={`/admin/products/${p.id}`} className="font-semibold text-burgundy-700 hover:underline">{tr(p.name as I18nText, locale)}</Link><DemoTag show={p.is_demo} label={t("demo")} />{p.is_featured && <span className="ml-1 text-gold-600">★</span>}</Td>
              <Td>{catName(p.category_id)}</Td>
              <Td className="tabular-nums">{p.discount_price != null ? <><s className="text-muted">{formatMoney(p.price, locale)}</s> {formatMoney(p.discount_price, locale)}</> : formatMoney(p.price, locale)}</Td>
              <Td className="tabular-nums">{p.track_stock ? p.stock_quantity : "∞"}</Td>
              <Td className="tabular-nums">{p.sold_count}</Td>
              <Td className="text-xs">{!p.is_active ? t("inactive") : !p.is_available ? t("unavailable") : t("active")}</Td>
              <Td><ActionButton size="sm" variant="ghost" action={deleteProduct.bind(null, p.id)} confirm={t("confirmDelete")} success={t("deleted")}>{t("delete")}</ActionButton></Td>
            </tr>
          );
        })}
      </Table>
      <Pager page={page} hasNext={(data?.length ?? 0) > PAGE_SIZE} base={`/admin/products${qs(f)}`} prevLabel={t("prev")} nextLabel={t("next")} />
    </div>
  );
}
