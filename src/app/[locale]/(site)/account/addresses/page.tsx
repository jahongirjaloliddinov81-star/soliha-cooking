import { MapPin } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge, Card } from "@/components/ui/primitives";
import { AddressActions, AddressForm } from "@/features/account/account-forms";
import { requirePageUser } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import type { Locale } from "@/i18n/routing";

export default async function AddressesPage({ params }: PageProps<"/[locale]/account/addresses">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const user = await requirePageUser("/account/addresses");
  const t = await getTranslations("account");
  const { data } = await (await createClient()).from("addresses").select("*").eq("user_id", user.id).order("created_at");
  return (
    <div className="space-y-6">
      {data && data.length > 0 && (
        <ul className="grid gap-4 md:grid-cols-2">
          {data.map((a) => (
            <li key={a.id}>
              <Card className="flex h-full flex-col gap-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="flex items-center gap-2 font-semibold"><MapPin className="size-4 text-gold-600" aria-hidden />{a.label || t("address")}</p>
                  {a.is_default && <Badge tone="gold">{t("default")}</Badge>}
                </div>
                <p className="text-sm text-chocolate-700">{[a.address_line, a.district].filter(Boolean).join(", ")}</p>
                {a.directions && <p className="text-sm text-muted">{a.directions}</p>}
                <div className="mt-auto"><AddressActions id={a.id} isDefault={a.is_default} /></div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Card className="p-6">
        <h2 className="mb-5 font-display text-2xl font-semibold">{t("newAddress")}</h2>
        <AddressForm />
      </Card>
    </div>
  );
}
