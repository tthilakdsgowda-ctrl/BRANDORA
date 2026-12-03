import React from "react";
import { notFound } from "next/navigation";
import { PRODUCTS, getBrandById, getProductBySlug } from "@/data/catalog";
import { ProductDetailClient } from "@/components/ProductDetailClient";

export function generateStaticParams() {
  return PRODUCTS.map((p) => ({ slug: p.slug }));
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = getProductBySlug(slug);
  if (!product) {
    notFound();
  }

  const brand = getBrandById(product.brandId);
  if (!brand) {
    notFound();
  }

  return <ProductDetailClient product={product} brand={brand} />;
}
