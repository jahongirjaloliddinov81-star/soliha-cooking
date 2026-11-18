import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge, Card } from "@/components/ui/primitives";
import { requirePageCapability } from "@/lib/auth/guards";

/** Phase 1: verifies the role system end-to-end. Real statistics arrive in Phase 5. */
export default async function AdminOverviewPage({ params }: PageProps<"/[locale]/admin">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requirePageCapability("dashboard.view", "/admin");
  const t = await getTranslations("admin");
  const tr = await getTranslations("roles");

  return (
    <div className="space-y-6">
      <h1 className="font-display text-4xl font-semibold">{t("overview")}</h1>
      <Card className="p-6">
        <p className="text-chocolate-600">{t("foundationNotice")}</p>
        <p className="mt-4 text-sm font-semibold">{t("yourRoles")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {user.roles.map((r) => (
            <Badge key={r} tone="gold">{tr(r)}</Badge>
          ))}
        </div>
      </Card>
    </div>
  );
}
