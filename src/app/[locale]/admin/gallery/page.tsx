import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { DemoTag, PageHeader } from "@/features/admin/bits";
import { GalleryUpload } from "@/features/admin/gallery-upload";
import { ActionButton, ActionForm, AdminCard, I18nField, Toggle } from "@/features/admin/ui";
import { imageUrl } from "@/lib/images";
import { tr, type I18nText } from "@/lib/i18n/text";
import { deleteAlbum, deleteGalleryImage, saveAlbum, updateGalleryImage } from "@/server/actions/admin/catalog";
import { staffPage } from "@/server/admin/page";

export default async function AdminGalleryPage({ params }: PageProps<"/[locale]/admin/gallery">) {
  const { locale, db, business, t } = await staffPage(params, "gallery.manage", "/admin/gallery");
  const [albums, images] = await Promise.all([
    db.from("gallery_albums").select("*").eq("business_id", business.id).order("sort_order"),
    db.from("gallery_images").select("*").eq("business_id", business.id).order("sort_order").limit(300),
  ]);
  const al = (albums.data ?? []).map((a) => ({ id: a.id as string, title: tr(a.title as I18nText, locale) }));
  return (
    <div className="space-y-6">
      <PageHeader title={t("gallery")} subtitle={t("galleryHint")} />
      <div className="grid gap-6 lg:grid-cols-2">
        <AdminCard title={t("uploadPhotos")}><GalleryUpload albums={al} /></AdminCard>
        <AdminCard title={t("albums")}>
          <ul className="mb-4 space-y-2">
            {albums.data?.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-sm">
                <span>{tr(a.title as I18nText, locale)}</span>
                <ActionButton size="sm" variant="ghost" className="text-burgundy-700" action={deleteAlbum.bind(null, a.id)} confirm={t("confirmDeleteAlbum")} success={t("deleted")}>{t("delete")}</ActionButton>
              </li>
            ))}
          </ul>
          <ActionForm action={saveAlbum.bind(null, null)} success={t("saved")} resetOnSuccess className="space-y-3">
            <I18nField name="title" label={t("albumTitle")} required maxLength={80} />
            <Button type="submit" size="sm">{t("addAlbum")}</Button>
          </ActionForm>
        </AdminCard>
      </div>
      <AdminCard title={`${t("photos")} · ${images.data?.length ?? 0}`}>
        {!images.data?.length ? <p className="text-sm text-muted">{t("noPhotos")}</p> : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {images.data.map((g) => (
              <li key={g.id} className="overflow-hidden rounded-xl border border-border">
                <img src={imageUrl(g.storage_path, "gallery") ?? ""} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                <div className="p-3">
                  <DemoTag show={g.is_demo} label={t("demo")} />
                  <ActionForm action={updateGalleryImage.bind(null, g.id)} success={t("saved")} className="space-y-2">
                    <I18nField name="caption" label={t("caption")} value={g.caption as I18nText | null} maxLength={200} />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label htmlFor={`al-${g.id}`}>{t("album")}</Label>
                        <select id={`al-${g.id}`} name="album_id" defaultValue={g.album_id ?? ""} className="h-10 w-full rounded-xl border border-border bg-white px-2 text-sm">
                          <option value="">—</option>
                          {al.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
                        </select>
                      </div>
                      <div><Label htmlFor={`so-${g.id}`}>{t("sortOrder")}</Label><Input id={`so-${g.id}`} name="sort_order" type="number" defaultValue={g.sort_order} /></div>
                    </div>
                    <Toggle name="show_on_home" label={t("showOnHome")} defaultChecked={g.show_on_home} />
                    <div className="flex justify-between">
                      <Button type="submit" size="sm">{t("save")}</Button>
                    </div>
                  </ActionForm>
                  <ActionButton size="sm" variant="ghost" className="mt-1 text-burgundy-700" action={deleteGalleryImage.bind(null, g.id)} confirm={t("confirmDelete")} success={t("deleted")}>{t("delete")}</ActionButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </AdminCard>
    </div>
  );
}
