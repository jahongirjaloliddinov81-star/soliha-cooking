import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageShell } from "@/components/layout/page-shell";
import { NewsCard } from "@/features/home/v2";
import type { Locale } from "@/i18n/routing";
import { imageUrl } from "@/lib/images";
import { tr } from "@/lib/i18n/text";
import { pageMetadata } from "@/lib/seo";
import { getNews, getNewsPost } from "@/server/content";

export async function generateMetadata({ params }: PageProps<"/[locale]/news/[slug]">): Promise<Metadata> {
  const { locale, slug } = (await params) as { locale: Locale; slug: string };
  const post = await getNewsPost(slug);
  if (!post) return {};
  return pageMetadata({ path: `/news/${slug}`, locale, title: tr(post.title, locale), description: post.excerpt ? tr(post.excerpt, locale) : undefined, image: imageUrl(post.image_path, "brand") ?? undefined });
}

export default async function NewsPostPage({ params }: PageProps<"/[locale]/news/[slug]">) {
  const { locale, slug } = (await params) as { locale: Locale; slug: string };
  setRequestLocale(locale);
  const t = await getTranslations("news");
  const post = await getNewsPost(slug);
  if (!post) notFound();
  const more = (await getNews(undefined, 4)).filter((p) => p.id !== post.id).slice(0, 3);
  const img = imageUrl(post.image_path, "brand");
  const date = new Intl.DateTimeFormat(locale === "ru" ? "ru-RU" : "uz-Latn-UZ", { dateStyle: "long" }).format(new Date(post.published_at));
  const title = tr(post.title, locale);
  const jsonLd = { "@context": "https://schema.org", "@type": "Article", headline: title, datePublished: post.published_at, ...(img ? { image: img } : {}) };

  return (
    <PageShell crumbs={[{ href: "/news", label: t("title") }, { label: title }]} a={title} eyebrow={`${t(`kind_${post.kind}`)} · ${date}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <article className="mx-auto max-w-3xl">
        {img && (
          <div className="relative mb-8 aspect-[16/9] overflow-hidden rounded-[1.75rem] bg-beige">
            <Image src={img} alt="" fill priority sizes="(min-width:768px) 768px, 100vw" className="object-cover" />
          </div>
        )}
        {post.excerpt && <p className="text-xl font-semibold leading-relaxed">{tr(post.excerpt, locale)}</p>}
        {post.body && <div className="mt-6 whitespace-pre-line text-lg leading-relaxed text-chocolate-600">{tr(post.body, locale)}</div>}
      </article>
      {more.length > 0 && (
        <div className="mt-16">
          <h2 className="mb-6 font-display text-2xl font-black">{t("more")}</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {more.map((p) => <NewsCard key={p.id} post={p} locale={locale} kindLabel={t(`kind_${p.kind}`)} />)}
          </div>
        </div>
      )}
    </PageShell>
  );
}
