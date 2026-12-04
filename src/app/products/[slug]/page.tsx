import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PRODUCTS } from "@/data/catalog";
import { ProductDetailClient } from "@/components/ProductDetailClient";
import { JsonLd } from "@/components/JsonLd";
import { buildSeoMetadata, evaluateIndexability } from "@/lib/seo/config";
import {
  getPublicApprovedBrands,
  getPublicPublishedProducts,
} from "@/lib/seo/data";
import {
  buildBreadcrumbSchema,
  buildProductSchema,
} from "@/lib/seo/structuredData";

export function generateStaticParams() {
  return PRODUCTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [products, brands] = await Promise.all([
    getPublicPublishedProducts(),
    getPublicApprovedBrands(),
  ]);
  const product = products.find((p) => p.slug === slug);
  const brand = product ? brands.find((b) => b.id === product.brandId) : null;

  if (!product || !brand) {
    return buildSeoMetadata({
      title: "Product Not Found | BRANDORA",
      description: "Requested product listing was not found.",
      canonicalPath: `/products/${slug}`,
      index: false,
    });
  }

  const desc = `${product.title} by ${brand.name} — ${product.price} ${product.currency} (${product.availability}). ${product.description}`;
  const gate = evaluateIndexability({
    brandCount: 1,
    productCount: 1,
    uniqueContentLength: desc.length,
  });

  return buildSeoMetadata({
    title: `${product.title} by ${brand.name} · ${product.currency} ${product.price} | BRANDORA`,
    description: desc.slice(0, 160),
    canonicalPath: `/products/${product.slug}`,
    index: gate.index,
    follow: gate.follow,
  });
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [products, brands] = await Promise.all([
    getPublicPublishedProducts(),
    getPublicApprovedBrands(),
  ]);
  const product = products.find((p) => p.slug === slug);
  if (!product) notFound();

  const brand = brands.find((b) => b.id === product.brandId);
  if (!brand) notFound();

  return (
    <>
      <JsonLd data={buildProductSchema(product, brand)} />
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Products", path: "/products" },
          {
            name: product.category,
            path: `/categories/${product.category.toLowerCase()}`,
          },
          { name: product.title, path: `/products/${product.slug}` },
        ])}
      />
      <ProductDetailClient product={product} brand={brand} />
    </>
  );
}
