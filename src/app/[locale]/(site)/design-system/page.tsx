import { Heart, ShoppingBag } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Badge, Card, Container, Input, Label, SectionHeading, Skeleton, Textarea } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/i18n/text";
import type { Locale } from "@/i18n/routing";

export const metadata = { robots: { index: false } };

const swatches = [
  ["Champagne gold", "bg-gold-500", "#C9A45C"],
  ["Warm cream", "bg-cream", "#FFF5E8"],
  ["Ivory", "bg-ivory", "#FAF6F0"],
  ["Dark chocolate", "bg-chocolate-900", "#261A18"],
  ["Elegant burgundy", "bg-burgundy-600", "#721F35"],
  ["Soft blush", "bg-blush-200", "#EAC7C7"],
  ["White", "bg-white", "#FFFFFF"],
] as const;

/** Living style guide for review. Development only (404 in production). */
export default async function DesignSystemPage({ params }: PageProps<"/[locale]/design-system">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const t = await getTranslations("designSystem");

  return (
    <Container className="space-y-16 py-16">
      <SectionHeading eyebrow="SOLIHA COOKING" title={t("title")} lead={t("note")} />

      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
        {swatches.map(([name, cls, hex]) => (
          <div key={hex}>
            <div className={`${cls} h-24 rounded-2xl border border-border shadow-soft`} />
            <p className="mt-2 text-sm font-semibold">{name}</p>
            <p className="text-xs text-muted">{hex}</p>
          </div>
        ))}
      </section>

      <section className="space-y-4">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-600">Typography</p>
        <h1 className="font-display text-7xl font-semibold">TORTlar olami!</h1>
        <h2 className="font-display text-5xl font-semibold italic">Мир тортов — Sifat, birinchi o&apos;rinda!</h2>
        <p className="max-w-2xl text-lg leading-relaxed text-chocolate-600">
          Manrope — Halol va pokiza mahsulotlar. Ўзбекча ва русча матнлар учун кириллица ҳам қўллаб-қувватланади.
        </p>
      </section>

      <section className="flex flex-wrap items-center gap-3">
        <Button>Buyurtma berish</Button>
        <Button variant="gold">Maxsus tort</Button>
        <Button variant="outline">Menyuni ko&apos;rish</Button>
        <Button variant="ghost">Ghost</Button>
        <Button loading>Loading</Button>
        <Button size="icon" variant="outline" aria-label="Favorite"><Heart className="size-5" /></Button>
        <Badge tone="gold">Yangi</Badge>
        <Badge tone="burgundy">-15%</Badge>
        <Badge tone="success">Mavjud</Badge>
        <Badge>Namuna</Badge>
      </section>

      <section className="grid gap-6 md:grid-cols-3">
        <Card className="group overflow-hidden transition-all duration-500 hover:-translate-y-1 hover:shadow-lift">
          <div className="aspect-[4/3] bg-gradient-to-br from-blush-100 to-cream" />
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-display text-2xl font-semibold">Product card</h3>
              <Badge>Namuna</Badge>
            </div>
            <p className="mt-1 text-sm text-muted">Short description of the product.</p>
            <div className="mt-4 flex items-center justify-between">
              <span className="font-semibold">{formatMoney(450000, locale)}</span>
              <Button size="icon" aria-label="Add to cart"><ShoppingBag className="size-5" /></Button>
            </div>
          </div>
        </Card>
        <Card className="space-y-4 p-6">
          <div><Label htmlFor="ds-name">Ism</Label><Input id="ds-name" placeholder="Ali Valiyev" /></div>
          <div><Label htmlFor="ds-note">Izoh</Label><Textarea id="ds-note" /></div>
        </Card>
        <Card className="space-y-3 p-6">
          <Skeleton className="aspect-[4/3]" />
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
        </Card>
      </section>

      <section className="flex items-center gap-8 rounded-[2rem] bg-chocolate-900 p-8">
        <Logo tone="light" />
        <div className="rounded-2xl bg-ivory px-6 py-4"><Logo /></div>
      </section>
    </Container>
  );
}
