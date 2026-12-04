import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrandCard } from "@/components/BrandCard";
import { ProductCard } from "@/components/ProductCard";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import {
  buildSeoMetadata,
  COUNTRY_SEO_TARGETS,
  evaluateIndexability,
  getSiteUrl,
} from "@/lib/seo/config";
import { getCountrySeoData } from "@/lib/seo/data";

export function generateStaticParams() {
  return COUNTRY_SEO_TARGETS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await getCountrySeoData(slug);
  if (!data) {
    return buildSeoMetadata({
      title: "Country Directory Not Found | BRANDORA",
      description: "Requested country brand directory was not found.",
      canonicalPath: `/countries/${slug}`,
      index: false,
    });
  }

  const gate = evaluateIndexability({
    brandCount: data.brands.length,
    productCount: data.products.length,
    uniqueContentLength: data.description.length,
  });

  // Only emit hreflang alternates for genuine non-empty regional landing pages
  const baseUrl = getSiteUrl();
  const languages: Record<string, string> = {};
  if (gate.index) {
    languages[data.hreflang] = `${baseUrl}/countries/${data.slug}`;
    languages["x-default"] = `${baseUrl}/brands`;
  }

  return buildSeoMetadata({
    title: `${data.title} (${data.countryName}) · Official Stores | BRANDORA`,
    description: `${data.description} Preferred local currency: ${data.currency}.`,
    canonicalPath: `/countries/${data.slug}`,
    index: gate.index,
    follow: gate.follow,
    languages: Object.keys(languages).length > 0 ? languages : undefined,
  });
}

export default async function CountrySeoPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getCountrySeoData(slug);
  if (!data) notFound();

  const gate = evaluateIndexability({
    brandCount: data.brands.length,
    productCount: data.products.length,
    uniqueContentLength: data.description.length,
  });

  return (
    <div className="mx-auto max-w-[1280px] space-y-10 px-5 py-10 sm:px-7">
      <Breadcrumbs
        items={[
          { name: "Home", path: "/" },
          { name: "Countries", path: "/countries" },
          { name: data.title, path: `/countries/${data.slug}` },
        ]}
      />

      <header className="space-y-2 border-b border-[#E2E5EB] pb-6">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-[#EEF2FF] px-3 py-0.5 font-semibold text-[#315CF5]">
            {data.languageLabel} · {data.currency}
          </span>
          {!gate.index && (
            <span className="rounded-full bg-amber-50 px-3 py-0.5 font-medium text-amber-800">
              Noindex (awaiting approved regional listings)
            </span>
          )}
        </div>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
          {data.title}
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[#6B7280]">
          {data.description}
        </p>
      </header>

      <section>
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          Approved Brands from {data.countryName} ({data.brands.length})
        </h2>
        {data.brands.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {data.brands.map((b) => (
              <BrandCard key={b.id} brand={b} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-8 text-sm text-[#6B7280]">
            No approved brands from {data.countryName} are currently indexed. Register or verify a brand from {data.countryName} to populate this regional directory.
          </div>
        )}
      </section>

      {data.products.length > 0 && (
        <section>
          <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
            Products from {data.title} ({data.products.length})
          </h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {data.products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      <aside className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-5">
        <p className="mb-3 text-xs font-bold uppercase tracking-wider text-[#6B7280]">
          Explore Other Country Directories
        </p>
        <div className="flex flex-wrap gap-2">
          {COUNTRY_SEO_TARGETS.filter((c) => c.slug !== data.slug).map((c) => (
            <Link
              key={c.slug}
              href={`/countries/${c.slug}`}
              className="rounded-full border border-[#E2E5EB] bg-white px-3.5 py-1.5 text-xs font-medium text-[#111111] hover:border-[#315CF5]"
            >
              {c.title}
            </Link>
          ))}
        </div>
      </aside>
    </div>
  );
}
