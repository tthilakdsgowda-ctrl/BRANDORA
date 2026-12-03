"use client";

import React, { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BRANDS, CATEGORIES, PRODUCTS, getBrandById } from "@/data/catalog";
import { ProductCard } from "@/components/ProductCard";
import { FilterBar } from "@/components/FilterBar";
import { Button } from "@/components/ui/Button";
import { SponsoredAdSlot } from "@/components/SponsoredAdSlot";

function ProductsListingInner() {
  const searchParams = useSearchParams();
  const initialCat = searchParams.get("category") ?? "All";

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(initialCat);
  const [priceRange, setPriceRange] = useState("All");
  const [brandId, setBrandId] = useState("All");
  const [sortBy, setSortBy] = useState("featured");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = PRODUCTS.filter((p) => {
      const brandName = getBrandById(p.brandId)?.name ?? "";
      if (
        q &&
        !(p.title + p.description + p.category + brandName)
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      if (category !== "All" && p.category !== category) return false;
      if (brandId !== "All" && p.brandId !== brandId) return false;
      if (priceRange === "under250" && p.price >= 250) return false;
      if (priceRange === "250to500" && (p.price < 250 || p.price > 500))
        return false;
      if (priceRange === "over500" && p.price <= 500) return false;
      return true;
    });

    if (sortBy === "price-asc") return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === "price-desc") return [...list].sort((a, b) => b.price - a.price);
    if (sortBy === "rating") return [...list].sort((a, b) => b.rating - a.rating);
    return list;
  }, [query, category, priceRange, brandId, sortBy]);

  const hasActiveFilters =
    query !== "" ||
    category !== "All" ||
    priceRange !== "All" ||
    brandId !== "All" ||
    sortBy !== "featured";

  const resetFilters = () => {
    setQuery("");
    setCategory("All");
    setPriceRange("All");
    setBrandId("All");
    setSortBy("featured");
  };

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-12 sm:px-7">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
            Product Exploration
          </p>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-[#111111]">
            Explore Products
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Filter across sample categories, price ranges, and brands.
          </p>
        </div>
        <span className="rounded-full border border-[#E2E5EB] bg-[#F5F6F8] px-3 py-1 text-xs font-medium text-[#6B7280]">
          {filtered.length} products
        </span>
      </div>

      <FilterBar hasActiveFilters={hasActiveFilters} onReset={resetFilters}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search products..."
          aria-label="Search products"
          className="h-10 min-w-[200px] flex-1 rounded-[10px] border border-[#E2E5EB] bg-white px-3.5 text-sm text-[#111111] focus:border-[#315CF5] focus:outline-none"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter by category"
          className="h-10 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm text-[#111111] focus:border-[#315CF5] focus:outline-none"
        >
          <option value="All">Category: All</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              Category: {c.name}
            </option>
          ))}
        </select>
        <select
          value={priceRange}
          onChange={(e) => setPriceRange(e.target.value)}
          aria-label="Filter by price range"
          className="h-10 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm text-[#111111] focus:border-[#315CF5] focus:outline-none"
        >
          <option value="All">Price: Any</option>
          <option value="under250">Under $250</option>
          <option value="250to500">$250 – $500</option>
          <option value="over500">$500+</option>
        </select>
        <select
          value={brandId}
          onChange={(e) => setBrandId(e.target.value)}
          aria-label="Filter by brand"
          className="h-10 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm text-[#111111] focus:border-[#315CF5] focus:outline-none"
        >
          <option value="All">Brand: All</option>
          {BRANDS.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Sort products"
          className="h-10 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm text-[#111111] focus:border-[#315CF5] focus:outline-none"
        >
          <option value="featured">Sort: Featured</option>
          <option value="price-asc">Price: Low → High</option>
          <option value="price-desc">Price: High → Low</option>
          <option value="rating">Highest Rated</option>
        </select>
      </FilterBar>

      {filtered.length > 0 ? (
        <div className="space-y-8">
          <SponsoredAdSlot placement="product" />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {filtered.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-12 text-center">
          <h2 className="mb-2 font-heading text-lg font-bold text-[#111111]">
            No products match your filters
          </h2>
          <p className="mb-5 text-sm text-[#6B7280]">
            Adjust your search query, price range, or category selection.
          </p>
          <Button variant="secondary" onClick={resetFilters}>
            Clear Filters
          </Button>
        </div>
      )}
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1280px] px-5 py-12 text-sm text-[#6B7280]">
          Loading product catalog...
        </div>
      }
    >
      <ProductsListingInner />
    </Suspense>
  );
}
