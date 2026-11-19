import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { PageHeader } from "@/features/admin/bits";
import { ImageField } from "@/features/admin/image-field";
import { ActionButton, ActionForm, AdminCard, I18nField, Toggle } from "@/features/admin/ui";
import { tr, type I18nText } from "@/lib/i18n/text";
import { deleteNewsPost, saveNewsPost } from "@/server/actions/admin/site-content";
import { fmtDateTime, staffPage, toLocalInput } from "@/server/admin/page";

type Post = { id: string; kind: "deal" | "news" | "blog"; slug: string; title: I18nText; excerpt: I18nText | null; body: I18nText | null; image_path: string | null; published_at: string; is_published: boolean };

function Fields({ p, t }: { p?: Post; t: (k: string) => string }) {
  const k = p?.id ?? "new";
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor={`kind-${k}`}>{t("newsKind")}</Label>
          <select id={`kind-${k}`} name="kind" defaultValue={p?.kind ?? "deal"} className="h-11 w-full rounded-xl border border-border bg-white px-3 text-sm">
            <option value="deal">{t("kindDeal")}</option>
            <option value="news">{t("kindNews")}</option>
            <option value="blog">{t("kindBlog")}</option>
          </select>
        </div>
        <div><Label htmlFor={`slug-${k}`}>{t("slug")}</Label><Input id={`slug-${k}`} name="slug" defaultValue={p?.slug} placeholder={t("slugAuto")} pattern="[a-z0-9\-]{2,80}" /></div>
        <div><Label htmlFor={`pub-${k}`}>{t("publishedAt")}</Label><Input id={`pub-${k}`} type="datetime-local" name="published_at" defaultValue={toLocalInput(p?.published_at)} /></div>
      </div>
      <I18nField name="title" label={t("title")} value={p?.title} required maxLength={160} />
      <I18nField name="excerpt" label={t("excerpt")} value={p?.excerpt} multiline maxLength={400} />
      <I18nField name="body" label={t("body")} value={p?.body} multiline maxLength={8000} />
      <ImageField name="image_path" bucket="brand" value={p?.image_path} label={t("image")} />
      <Toggle name="is_published" label={t("published")} defaultChecked={p?.is_published ?? true} />
    </div>
  );
}

export default async function AdminNewsPage({ params }: PageProps<"/[locale]/admin/news">) {
  const { locale, db, business, t } = await staffPage(params, "content.manage", "/admin/news");
  const { data } = await db.from("news_posts").select("*").eq("business_id", business.id).order("published_at", { ascending: false });
  const tt = t as unknown as (k: string) => string;
  const kind = { deal: t("kindDeal"), news: t("kindNews"), blog: t("kindBlog") };
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("newsAdmin")} subtitle={t("newsAdminHint")} />
      <AdminCard title={t("newsList")}>
        {!data?.length && <p className="mb-4 text-sm text-muted">{t("nothingYet")}</p>}
        <ul className="mb-6 space-y-3">
          {(data as Post[] | null)?.map((p) => (
            <li key={p.id} className="rounded-xl border border-border">
              <details>
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 p-3">
                  <span><span className="mr-2 rounded-full bg-gold-100 px-2 py-0.5 text-xs font-bold">{kind[p.kind]}</span><b>{tr(p.title, locale)}</b>{!p.is_published && <span className="ml-2 text-xs text-muted">({t("draft")})</span>}</span>
                  <span className="text-xs text-muted">{fmtDateTime(p.published_at, locale)}</span>
                </summary>
                <div className="border-t border-border p-3">
                  <ActionForm action={saveNewsPost.bind(null, p.id)} success={t("saved")} className="space-y-3"><Fields p={p} t={tt} /><Button type="submit" size="sm">{t("save")}</Button></ActionForm>
                  <ActionButton size="sm" variant="ghost" className="mt-2 text-danger" action={deleteNewsPost.bind(null, p.id)} confirm={t("confirmDelete")} success={t("deleted")}>{t("delete")}</ActionButton>
                </div>
              </details>
            </li>
          ))}
        </ul>
        <h3 className="mb-3 font-semibold">{t("addPost")}</h3>
        <ActionForm action={saveNewsPost.bind(null, null)} success={t("saved")} resetOnSuccess className="space-y-3"><Fields t={tt} /><Button type="submit">{t("addPost")}</Button></ActionForm>
      </AdminCard>
    </div>
  );
}
