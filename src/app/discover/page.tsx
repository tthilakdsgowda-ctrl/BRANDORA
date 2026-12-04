import type { Metadata } from "next";
import React from "react";
import { BRANDS, BRAND_COLLECTIONS, PRODUCTS } from "@/data/catalog";
import { BrandCard } from "@/components/BrandCard";
import { ProductCard } from "@/components/ProductCard";

export const metadata: Metadata = {
  title: "Discover Global Brand Collections | BRANDORA",
  description:
    "Browse curated global collections, emerging independent labels, newly onboarded houses, and verified flagship brands.",
  alternates: { canonical: "/discover" },
};

export default function DiscoverCollectionsPage() {
  const newBrands = BRANDS.filter((b) => b.isNew);
  const emergingBrands = BRANDS.filter((b) => b.isEmerging);
  const featuredBrands = BRANDS.filter((b) => b.isFeatured);
  const newestProducts = [...PRODUCTS]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 4);

  return (
    <div className="mx-auto max-w-[1280px] space-y-14 px-5 py-12 sm:px-7">
      <div>
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
          Global Curations
        </p>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
          Global Brand Collections &amp; Discovery
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#6B7280]">
          Explore curated global brand collections, emerging independents, newly onboarded houses, and featured listings — ranked transparently by quality and engagement.
        </p>
      </div>

      {/* Global Brand Collections */}
      <section className="space-y-8">
        <h2 className="font-heading text-2xl font-bold text-[#111111]">
          Global Brand Collections
        </h2>
        {BRAND_COLLECTIONS.map((col) => {
          const colBrands = BRANDS.filter((b) => col.brandIds.includes(b.id));
          return (
            <div
              key={col.id}
              className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-6"
            >
              <div className="mb-5">
                <h3 className="font-heading text-xl font-bold text-[#111111]">
                  {col.title}
                </h3>
                <p className="mt-1 text-sm text-[#6B7280]">{col.subtitle}</p>
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {colBrands.map((brand) => (
                  <BrandCard key={brand.id} brand={brand} />
                ))}
              </div>
            </div>
          );
        })}
      </section>

      {/* Newly Registered & Emerging Brands */}
      <section>
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          Newly Registered Brands ({newBrands.length})
        </h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {newBrands.map((brand) => (
            <BrandCard key={brand.id} brand={brand} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          Emerging Brands ({emergingBrands.length})
        </h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {emergingBrands.map((brand) => (
            <BrandCard key={brand.id} brand={brand} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          Featured Brands ({featuredBrands.length})
        </h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {featuredBrands.map((brand) => (
            <BrandCard key={brand.id} brand={brand} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          Newest Products
        </h2>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {newestProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>
    </div>
  );
}
