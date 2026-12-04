import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrandCard } from "@/components/BrandCard";
import { ProductCard } from "@/components/ProductCard";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SponsoredAdSlot } from "@/components/SponsoredAdSlot";
import { AffiliateProductShelf } from "@/components/AffiliateProductShelf";
import {
  buildSeoMetadata,
  CORE_CATEGORY_SLUGS,
  COUNTRY_SEO_TARGETS,
  evaluateIndexability,
} from "@/lib/seo/config";
import { getCategorySeoData } from "@/lib/seo/data";

export function generateStaticParams() {
  return CORE_CATEGORY_SLUGS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await getCategorySeoData(slug);
  if (!data) {
    return buildSeoMetadata({
      title: "Category Not Found | BRANDORA",
      description: "Requested category directory was not found.",
      canonicalPath: `/categories/${slug}`,
      index: false,
    });
  }

  const gate = evaluateIndexability({
    brandCount: data.brands.length,
    productCount: data.products.length,
    uniqueContentLength: data.description.length,
  });

  return buildSeoMetadata({
    title: `${data.name} Brands & Official Products | BRANDORA`,
    description: `${data.description} Explore ${data.brands.length} brands and ${data.products.length} products in ${data.name}.`,
    canonicalPath: `/categories/${data.slug}`,
    index: gate.index,
    follow: gate.follow,
  });
}

export default async function CategorySeoPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getCategorySeoData(slug);
  if (!data) notFound();

  return (
    <div className="mx-auto max-w-[1280px] space-y-10 px-5 py-10 sm:px-7">
      <Breadcrumbs
        items={[
          { name: "Home", path: "/" },
          { name: "Categories", path: "/categories" },
          { name: data.name, path: `/categories/${data.slug}` },
        ]}
      />

      <header className="space-y-2 border-b border-[#E2E5EB] pb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#315CF5]">
          Global Category Discovery
        </p>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
          {data.name} Brands &amp; Products
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[#6B7280]">
          {data.description}
        </p>
      </header>

      <SponsoredAdSlot placement="category" />
      <AffiliateProductShelf
        category={data.name}
        title={`${data.name} — Approved Affiliate Offers`}
        sourceTag={`category_${data.slug}`}
      />

      <section>
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          {data.name} Brands ({data.brands.length})
        </h2>
        {data.brands.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {data.brands.map((b) => (
              <BrandCard key={b.id} brand={b} />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-6 text-sm text-[#6B7280]">
            No approved brands currently listed in {data.name}.
          </p>
        )}
      </section>

      <section>
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          {data.name} Products ({data.products.length})
        </h2>
        {data.products.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {data.products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-6 text-sm text-[#6B7280]">
            No published products currently listed in {data.name}.
          </p>
        )}
      </section>

      {/* Internal Linking Mesh */}
      <aside className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-6 space-y-4">
        <h3 className="font-heading text-sm font-bold text-[#111111]">
          Explore Related Categories &amp; Countries
        </h3>
        <div className="flex flex-wrap gap-2">
          {CORE_CATEGORY_SLUGS.filter((c) => c.slug !== data.slug).map((c) => (
            <Link
              key={c.slug}
              href={`/categories/${c.slug}`}
              className="rounded-full border border-[#E2E5EB] bg-white px-3.5 py-1.5 text-xs font-medium text-[#111111] hover:border-[#315CF5] hover:text-[#315CF5]"
            >
              {c.name}
            </Link>
          ))}
          {COUNTRY_SEO_TARGETS.map((ct) => (
            <Link
              key={ct.slug}
              href={`/countries/${ct.slug}`}
              className="rounded-full border border-[#E2E5EB] bg-white px-3.5 py-1.5 text-xs font-medium text-[#315CF5] hover:bg-[#EEF2FF]"
            >
              {ct.title}
            </Link>
          ))}
        </div>
      </aside>
    </div>
  );
}
