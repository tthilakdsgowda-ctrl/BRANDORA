import React from "react";
import { notFound } from "next/navigation";
import { BRANDS, PRODUCTS, getBrandBySlug } from "@/data/catalog";
import { BrandDetailClient } from "@/components/BrandDetailClient";

export function generateStaticParams() {
  return BRANDS.map((b) => ({ slug: b.slug }));
}

export default async function BrandProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const brand = getBrandBySlug(slug);

  if (!brand) {
    notFound();
  }

  const brandProducts = PRODUCTS.filter((p) => p.brandId === brand.id);

  return <BrandDetailClient brand={brand} products={brandProducts} />;
}
