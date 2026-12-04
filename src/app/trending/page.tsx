import type { Metadata } from "next";
import React from "react";
import { BRANDS, CATEGORIES, PRODUCTS } from "@/data/catalog";
import {
  computeBrandDiscoveryScore,
  computeProductDiscoveryScore,
} from "@/lib/discovery/engine";
import { BrandCard } from "@/components/BrandCard";
import { ProductCard } from "@/components/ProductCard";
import { CategoryCard } from "@/components/CategoryCard";
import { LinkButton } from "@/components/ui/Button";
import { AffiliateProductShelf } from "@/components/AffiliateProductShelf";

export const metadata: Metadata = {
  title: "Trending Brands & Most-Explored Products | BRANDORA",
  description:
    "Explore fastest-rising global brands, popular product releases, and top categories ranked transparently by engagement and profile quality.",
  alternates: { canonical: "/trending" },
};

export default function TrendingPage() {
  const trendingBrands = [...BRANDS]
    .filter((b) => b.isTrending)
    .sort((a, b) => computeBrandDiscoveryScore(b) - computeBrandDiscoveryScore(a));

  const featuredBrands = BRANDS.filter((b) => b.isFeatured);
  const emergingBrands = BRANDS.filter((b) => b.isEmerging);
  const newlyRegisteredBrands = [...BRANDS].sort(
    (a, b) => Number(b.founded) - Number(a.founded)
  ).slice(0, 3);

  const popularProducts = [...PRODUCTS]
    .sort((a, b) => computeProductDiscoveryScore(b) - computeProductDiscoveryScore(a))
    .slice(0, 4);

  const popularCategories = CATEGORIES.slice(0, 4);

  return (
    <div className="mx-auto max-w-[1280px] space-y-12 px-5 py-12 sm:px-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
            Transparent Organic Ranking
          </p>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-[#111111]">
            Trending &amp; Discovery
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#6B7280]">
            Ranked strictly by engagement signals and listing completeness — never influenced by paid advertising placements.
          </p>
        </div>
        <LinkButton href="/discover" variant="outline" size="sm">
          Global Brand Collections →
        </LinkButton>
      </div>

      <section>
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          Trending Brands
        </h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {trendingBrands.map((brand) => (
            <BrandCard key={brand.id} brand={brand} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          Popular Products
        </h2>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {popularProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          Featured Brands
        </h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {featuredBrands.slice(0, 3).map((brand) => (
            <BrandCard key={brand.id} brand={brand} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          Newly Registered &amp; Emerging Brands
        </h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {(emergingBrands.length >= 3 ? emergingBrands : newlyRegisteredBrands)
            .slice(0, 3)
            .map((brand) => (
              <BrandCard key={brand.id} brand={brand} />
            ))}
        </div>
      </section>

      <section>
        <AffiliateProductShelf
          trending
          title="Trending Affiliate Partner Products"
          sourceTag="trending"
          className="mb-8"
        />
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          Popular Categories
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {popularCategories.map((category) => (
            <CategoryCard key={category.id} category={category} />
          ))}
        </div>
      </section>
    </div>
  );
}
