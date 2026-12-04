import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { buildSeoMetadata, BUILTIN_EDITORIAL_GUIDES } from "@/lib/seo/config";
import { getEditorialGuideBySlug } from "@/lib/seo/data";
import { buildArticleSchema } from "@/lib/seo/structuredData";
import { SocialShareBar } from "@/components/SocialShareBar";

export function generateStaticParams() {
  return BUILTIN_EDITORIAL_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getEditorialGuideBySlug(slug);
  if (!article) {
    return buildSeoMetadata({
      title: "Guide Not Found | BRANDORA",
      description: "Requested editorial guide was not found.",
      canonicalPath: `/guides/${slug}`,
      index: false,
    });
  }

  return buildSeoMetadata({
    title: article.metaTitle || article.title,
    description: article.metaDescription,
    canonicalPath: `/guides/${article.slug}`,
    ogType: "article",
  });
}

export default async function EditorialGuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await getEditorialGuideBySlug(slug);
  if (!article) notFound();

  return (
    <article className="mx-auto max-w-[900px] space-y-8 px-5 py-10 sm:px-7">
      <JsonLd data={buildArticleSchema(article)} />
      <Breadcrumbs
        items={[
          { name: "Home", path: "/" },
          { name: "Guides", path: "/guides" },
          { name: article.title, path: `/guides/${article.slug}` },
        ]}
      />

      <header className="space-y-3 border-b border-[#E2E5EB] pb-6">
        <span className="inline-block rounded-full bg-[#EEF2FF] px-3 py-1 text-xs font-semibold text-[#315CF5]">
          {article.categoryLabel}
        </span>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold leading-tight tracking-tight text-[#111111]">
          {article.title}
        </h1>
        <p className="text-sm text-[#6B7280]">
          By <strong className="text-[#111111]">{article.author}</strong> · Updated {article.updatedAt}
        </p>
        <p className="text-base leading-relaxed text-[#374151]">
          {article.summary}
        </p>
      </header>

      <div className="space-y-6">
        {article.sections.map((sec) => (
          <section key={sec.heading} className="space-y-2">
            <h2 className="font-heading text-xl font-bold text-[#111111]">
              {sec.heading}
            </h2>
            <p className="text-[15px] leading-relaxed text-[#4B5563]">
              {sec.body}
            </p>
          </section>
        ))}
      </div>

      <SocialShareBar path={`/guides/${article.slug}`} title={article.title} />

      {article.relatedLinks.length > 0 && (
        <aside className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-5 space-y-3">
          <h3 className="font-heading text-sm font-bold text-[#111111]">
            Continue Exploring
          </h3>
          <div className="flex flex-wrap gap-2">
            {article.relatedLinks.map((lnk) => (
              <Link
                key={lnk.href}
                href={lnk.href}
                className="rounded-full border border-[#E2E5EB] bg-white px-4 py-1.5 text-xs font-semibold text-[#315CF5] hover:bg-[#EEF2FF]"
              >
                {lnk.label} →
              </Link>
            ))}
          </div>
        </aside>
      )}
    </article>
  );
}
