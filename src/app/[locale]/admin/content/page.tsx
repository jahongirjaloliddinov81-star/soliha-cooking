import { Button } from "@/components/ui/button";
import { PageHeader } from "@/features/admin/bits";
import { ImageField } from "@/features/admin/image-field";
import { ActionForm, AdminCard, I18nField } from "@/features/admin/ui";
import type { I18nText } from "@/lib/i18n/text";
import { saveContentBlock } from "@/server/actions/admin/settings";
import { staffPage } from "@/server/admin/page";

/** Every key here is actually read by a public page. Empty = built-in default text. */
const BLOCKS: { key: string; group: string; kind: "text" | "long" | "image"; max: number }[] = [
  { key: "home.hero.title", group: "home", kind: "text", max: 160 },
  { key: "home.hero.subtitle", group: "home", kind: "long", max: 400 },
  { key: "home.hero.image", group: "home", kind: "image", max: 500 },
  { key: "home.custom_cake.title", group: "home", kind: "text", max: 160 },
  { key: "home.custom_cake.image", group: "home", kind: "image", max: 500 },
  { key: "about.body", group: "about", kind: "long", max: 6000 },
  { key: "footer.description", group: "about", kind: "long", max: 400 },
  { key: "custom_cake.page.title", group: "customCake", kind: "text", max: 160 },
  { key: "custom_cake.page.subtitle", group: "customCake", kind: "long", max: 400 },
  { key: "custom_cake.notice", group: "customCake", kind: "long", max: 600 },
  { key: "legal.privacy", group: "legal", kind: "long", max: 10000 },
  { key: "legal.terms", group: "legal", kind: "long", max: 10000 },
];

export default async function AdminContentPage({ params }: PageProps<"/[locale]/admin/content">) {
  const { db, business, t } = await staffPage(params, "content.manage", "/admin/content");
  const { data } = await db.from("content_blocks").select("key, value").eq("business_id", business.id);
  const val = (k: string) => (data?.find((d) => d.key === k)?.value ?? null) as I18nText | null;
  const groups = [...new Set(BLOCKS.map((b) => b.group))];
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={t("content")} subtitle={t("contentHint")} />
      {groups.map((g) => (
        <AdminCard key={g} title={t(`cg_${g}` as never)}>
          <div className="space-y-6">
            {BLOCKS.filter((b) => b.group === g).map((b) => (
              <ActionForm key={b.key} action={saveContentBlock.bind(null, b.key)} success={t("saved")} className="space-y-2 border-b border-border pb-6 last:border-0 last:pb-0">
                {b.kind === "image" ? (
                  <ImageField name="value_uz" bucket="brand" asUrl value={val(b.key)?.uz} label={t(`cb_${b.key.replaceAll(".", "_")}` as never)} />
                ) : (
                  <I18nField name="value" label={t(`cb_${b.key.replaceAll(".", "_")}` as never)} value={val(b.key)} multiline={b.kind === "long"} maxLength={b.max} />
                )}
                <div className="flex items-center gap-3">
                  <Button type="submit" size="sm">{t("save")}</Button>
                  <span className="text-xs text-muted">{val(b.key) ? t("customized") : t("usingDefault")}</span>
                </div>
              </ActionForm>
            ))}
          </div>
        </AdminCard>
      ))}
    </div>
  );
}
