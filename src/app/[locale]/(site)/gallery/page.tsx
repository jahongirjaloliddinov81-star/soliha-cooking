import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Container } from "@/components/ui/primitives";
import { GalleryGrid } from "@/features/gallery/gallery-grid";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { tr } from "@/lib/i18n/text";
import { pageMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { getGallery } from "@/server/catalog";

export async function generateMetadata({ params }: PageProps<"/[locale]/gallery">): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const t = await getTranslations({ locale, namespace: "gallery" });
  return pageMetadata({ path: "/gallery", locale, title: t("title"), description: t("lead") });
}

export default async function GalleryPage({ params, searchParams }: PageProps<"/[locale]/gallery">) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const sp = await searchParams;
  const album = typeof sp.album === "string" ? sp.album : undefined;
  const t = await getTranslations("gallery");
  const { albums, images } = await getGallery({ album });

  return (
    <Container className="py-14 sm:py-20">
      <header className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold-600">{t("eyebrow")}</p>
        <h1 className="mt-3 font-display text-6xl font-semibold">{t("title")}</h1>
        <p className="mt-4 text-lg text-muted">{t("lead")}</p>
      </header>
      {albums.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-2">
          <Link href="/gallery" className={cn("rounded-pill px-4 py-2 text-sm font-semibold", !album ? "bg-chocolate-900 text-white" : "bg-white shadow-soft")}>{t("all")}</Link>
          {albums.map((a) => (
            <Link key={a.id} href={`/gallery?album=${a.slug}`} className={cn("rounded-pill px-4 py-2 text-sm font-semibold", album === a.slug ? "bg-chocolate-900 text-white" : "bg-white shadow-soft")}>
              {tr(a.title, locale)}
            </Link>
          ))}
        </div>
      )}
      <div className="mt-10">
        {images.length === 0 ? (
          <p className="py-16 text-center text-muted">{t("empty")}</p>
        ) : (
          <GalleryGrid images={images.map((i) => ({ id: i.id, src: imageUrl(i.storage_path, "gallery")!, caption: i.caption, is_demo: i.is_demo }))} />
        )}
      </div>
    </Container>
  );
}
