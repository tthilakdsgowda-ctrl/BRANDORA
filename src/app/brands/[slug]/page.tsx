import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BRANDS } from "@/data/catalog";
import { BrandDetailClient } from "@/components/BrandDetailClient";
import { JsonLd } from "@/components/JsonLd";
import { buildSeoMetadata, evaluateIndexability } from "@/lib/seo/config";
import {
  getPublicApprovedBrands,
  getPublicPublishedProducts,
} from "@/lib/seo/data";
import {
  buildBrandSchema,
  buildBreadcrumbSchema,
} from "@/lib/seo/structuredData";

export function generateStaticParams() {
  return BRANDS.map((b) => ({ slug: b.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [brands, products] = await Promise.all([
    getPublicApprovedBrands(),
    getPublicPublishedProducts(),
  ]);
  const brand = brands.find((b) => b.slug === slug);
  if (!brand) {
    return buildSeoMetadata({
      title: "Brand Not Found | BRANDORA",
      description: "Requested brand profile was not found.",
      canonicalPath: `/brands/${slug}`,
      index: false,
    });
  }

  const brandProducts = products.filter((p) => p.brandId === brand.id);
  const descText = `${brand.name} (${brand.country}, ${brand.category}) — ${brand.description || brand.tagline} Official website & ${brandProducts.length} product listings on BRANDORA.`;
  const gate = evaluateIndexability({
    brandCount: 1,
    productCount: brandProducts.length,
    uniqueContentLength: descText.length,
  });

  return buildSeoMetadata({
    title: `${brand.name} — ${brand.country} ${brand.category} Brand | BRANDORA`,
    description: descText.slice(0, 160),
    canonicalPath: `/brands/${brand.slug}`,
    index: gate.index,
    follow: gate.follow,
  });
}

export default async function BrandProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [brands, products] = await Promise.all([
    getPublicApprovedBrands(),
    getPublicPublishedProducts(),
  ]);
  const brand = brands.find((b) => b.slug === slug);

  if (!brand) {
    notFound();
  }

  const brandProducts = products.filter((p) => p.brandId === brand.id);
  const countrySlug = `${brand.country.toLowerCase().replace(/\s+/g, "-")}-brands`;

  return (
    <>
      <JsonLd data={buildBrandSchema(brand)} />
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Brands", path: "/brands" },
          { name: `${brand.country} Brands`, path: `/countries/${countrySlug}` },
          { name: brand.name, path: `/brands/${brand.slug}` },
        ])}
      />
      <BrandDetailClient brand={brand} products={brandProducts} />
    </>
  );
}
