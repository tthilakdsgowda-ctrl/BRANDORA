"use client";

import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BRANDS, CATEGORIES, PRODUCTS } from "@/data/catalog";
import { BrandCard } from "@/components/BrandCard";
import { ProductCard } from "@/components/ProductCard";
import { SponsoredAdSlot } from "@/components/SponsoredAdSlot";
import { AffiliateProductShelf } from "@/components/AffiliateProductShelf";
import type { CategoryId } from "@/types/brandora";

function CategoriesInner() {
  const params = useSearchParams();
  const paramCat = params.get("cat") as CategoryId | null;
  const initialCat: CategoryId = CATEGORIES.some((c) => c.id === paramCat)
    ? (paramCat as CategoryId)
    : "Fashion";

  const [activeCategory, setActiveCategory] = useState<CategoryId>(initialCat);

  const catBrands = BRANDS.filter((b) => b.category === activeCategory);
  const catProducts = PRODUCTS.filter((p) => p.category === activeCategory);

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-12 sm:px-7">
      <div className="mb-8">
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
          8 Global Categories
        </p>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-[#111111]">
          Categories
        </h1>
        <p className="mt-1 text-sm text-[#6B7280]">
          Select any sector to explore sample brands and product listings.
        </p>
      </div>

      <div className="mb-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {CATEGORIES.map((cat) => {
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              aria-pressed={active}
              className={`rounded-2xl border p-5 text-left transition-all focus-ring ${
                active
                  ? "border-2 border-[#315CF5] bg-[#EEF2FF]"
                  : "border-[#E2E5EB] bg-white hover:border-[#CBD0D9]"
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-heading text-base font-bold text-[#111111]">
                  {cat.name}
                </span>
                <span className="text-xs font-semibold text-[#315CF5]">
                  {cat.sampleCount}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#6B7280]">
                {cat.description}
              </p>
            </button>
          );
        })}
      </div>

      <section className="mb-10">
        <SponsoredAdSlot placement="category" className="mb-8" />
        <AffiliateProductShelf
          category={activeCategory}
          title={`${activeCategory} — Affiliate Partner Offers`}
          sourceTag="category"
          className="mb-8"
        />
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          {activeCategory} — Brands ({catBrands.length})
        </h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {catBrands.map((brand) => (
            <BrandCard key={brand.id} brand={brand} />
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          {activeCategory} — Products ({catProducts.length})
        </h2>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {catProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>
    </div>
  );
}

export default function CategoriesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1280px] px-5 py-12 text-sm text-[#6B7280]">
          Loading categories...
        </div>
      }
    >
      <CategoriesInner />
    </Suspense>
  );
}
