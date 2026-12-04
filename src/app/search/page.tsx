"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BRANDS, CATEGORIES } from "@/data/catalog";
import type {
  DiscoverySearchResult,
  DiscoverySort,
} from "@/lib/discovery/engine";
import { SearchBar } from "@/components/SearchBar";
import { FilterBar } from "@/components/FilterBar";
import { BrandCard } from "@/components/BrandCard";
import { ProductCard } from "@/components/ProductCard";
import { SponsoredPlacement } from "@/components/SponsoredPlacement";
import { SponsoredAdSlot } from "@/components/SponsoredAdSlot";
import { AffiliateProductShelf } from "@/components/AffiliateProductShelf";
import { Button } from "@/components/ui/Button";
import { trackDiscoveryEvent } from "@/lib/analytics/trackClient";

function SearchResultsInner() {
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const urlCountry = searchParams.get("country") ?? "All";

  const [query, setQuery] = useState(urlQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(urlQuery);
  const [category, setCategory] = useState("All");
  const [country, setCountry] = useState(urlCountry);
  const [brandId, setBrandId] = useState("All");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [availability, setAvailability] = useState("All");
  const [minRating, setMinRating] = useState("0");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<DiscoverySort>("relevance");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DiscoverySearchResult | null>(null);

  const countries = useMemo(
    () => ["All", ...Array.from(new Set(BRANDS.map((b) => b.country)))],
    []
  );

  // Sync URL query param updates
  useEffect(() => {
    setQuery(urlQuery);
    setDebouncedQuery(urlQuery);
  }, [urlQuery]);

  // Debounce search query (250ms)
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  // Execute unified discovery search API
  useEffect(() => {
    const controller = new AbortController();
    async function runSearch() {
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams();
        if (debouncedQuery.trim()) qs.set("q", debouncedQuery.trim());
        if (category !== "All") qs.set("category", category);
        if (country !== "All") qs.set("country", country);
        if (brandId !== "All") qs.set("brandId", brandId);
        if (availability !== "All") qs.set("availability", availability);
        if (minPrice) qs.set("minPrice", minPrice);
        if (maxPrice) qs.set("maxPrice", maxPrice);
        if (Number(minRating) > 0) qs.set("minRating", minRating);
        if (verifiedOnly) qs.set("verifiedOnly", "true");
        qs.set("sort", sortBy);
        qs.set("page", String(page));
        qs.set("limit", "8");

        const res = await fetch(`/api/discovery/search?${qs.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("Failed to fetch search results.");
        const data = (await res.json()) as DiscoverySearchResult;
        setResult(data);

        if (debouncedQuery.trim()) {
          trackDiscoveryEvent({
            eventType: "search_query",
            searchQuery: debouncedQuery.trim(),
          });
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError(
            err instanceof Error ? err.message : "Search request failed."
          );
        }
      } finally {
        setLoading(false);
      }
    }
    runSearch();
    return () => controller.abort();
  }, [
    debouncedQuery,
    category,
    country,
    brandId,
    availability,
    minPrice,
    maxPrice,
    minRating,
    verifiedOnly,
    sortBy,
    page,
  ]);

  const sponsoredBrands = useMemo(
    () => BRANDS.filter((b) => b.isSponsored),
    []
  );

  const hasActiveFilters =
    category !== "All" ||
    country !== "All" ||
    brandId !== "All" ||
    availability !== "All" ||
    minPrice !== "" ||
    maxPrice !== "" ||
    minRating !== "0" ||
    verifiedOnly ||
    sortBy !== "relevance";

  const resetFilters = () => {
    setCategory("All");
    setCountry("All");
    setBrandId("All");
    setAvailability("All");
    setMinPrice("");
    setMaxPrice("");
    setMinRating("0");
    setVerifiedOnly(false);
    setSortBy("relevance");
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-12 sm:px-7">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
            Global Discovery Engine
          </p>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-[#111111]">
            {debouncedQuery.trim()
              ? `Search Results for “${debouncedQuery.trim()}”`
              : "Search Brands & Products"}
          </h1>
        </div>
        {result && (
          <span className="rounded-full border border-[#E2E5EB] bg-[#F5F6F8] px-3 py-1 text-xs font-medium text-[#6B7280]">
            {result.totalBrands} brands · {result.totalProducts} products
            {result.cached ? " · cached" : ""}
          </span>
        )}
      </div>

      <SearchBar
        initialQuery={query}
        submitToSearchPage={false}
        onQueryChange={setQuery}
        className="mb-5"
      />

      <FilterBar hasActiveFilters={hasActiveFilters} onReset={resetFilters}>
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by category"
          className="h-10 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm text-[#111111]"
        >
          <option value="All">Category: All</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={country}
          onChange={(e) => {
            setCountry(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by country"
          className="h-10 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm text-[#111111]"
        >
          {countries.map((c) => (
            <option key={c} value={c}>
              Country: {c}
            </option>
          ))}
        </select>

        <select
          value={brandId}
          onChange={(e) => {
            setBrandId(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by brand"
          className="h-10 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm text-[#111111]"
        >
          <option value="All">Brand: All</option>
          {BRANDS.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>

        <input
          type="number"
          min="0"
          value={minPrice}
          onChange={(e) => {
            setMinPrice(e.target.value);
            setPage(1);
          }}
          placeholder="Min $"
          aria-label="Minimum price USD"
          className="h-10 w-24 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm text-[#111111]"
        />
        <input
          type="number"
          min="0"
          value={maxPrice}
          onChange={(e) => {
            setMaxPrice(e.target.value);
            setPage(1);
          }}
          placeholder="Max $"
          aria-label="Maximum price USD"
          className="h-10 w-24 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm text-[#111111]"
        />

        <select
          value={availability}
          onChange={(e) => {
            setAvailability(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by availability"
          className="h-10 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm text-[#111111]"
        >
          <option value="All">Availability: Any</option>
          <option value="In Stock">In Stock</option>
          <option value="Limited Edition">Limited Edition</option>
          <option value="Pre-Order">Pre-Order</option>
        </select>

        <select
          value={minRating}
          onChange={(e) => {
            setMinRating(e.target.value);
            setPage(1);
          }}
          aria-label="Minimum rating"
          className="h-10 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm text-[#111111]"
        >
          <option value="0">Rating: Any</option>
          <option value="4.5">★ 4.5+</option>
          <option value="4.8">★ 4.8+</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as DiscoverySort)}
          aria-label="Sort results"
          className="h-10 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm text-[#111111]"
        >
          <option value="relevance">Sort: Organic Relevance</option>
          <option value="popularity">Sort: Most Popular</option>
          <option value="newest">Sort: Newest</option>
          <option value="price-asc">Price: Low → High</option>
          <option value="price-desc">Price: High → Low</option>
        </select>

        <label className="inline-flex cursor-pointer items-center gap-2 px-1 text-[13px] font-medium text-[#111111]">
          <input
            type="checkbox"
            checked={verifiedOnly}
            onChange={(e) => {
              setVerifiedOnly(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-[#CBD0D9] text-[#315CF5]"
          />
          Verified Only
        </label>
      </FilterBar>

      {/* Isolated Sponsored Placement — Clearly Badged */}
      <div className="mb-9">
        <SponsoredPlacement brands={sponsoredBrands} layout="banner" />
      </div>

      {error && (
        <div className="mb-8 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && !result ? (
        <div className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-12 text-center text-sm text-[#6B7280]">
          Searching global brands and products...
        </div>
      ) : (
        <>
          <SponsoredAdSlot placement="search" className="mb-8" />
          <AffiliateProductShelf
            query={debouncedQuery.trim()}
            category={category}
            title="Affiliate Partner Search Matches"
            sourceTag="search"
            className="mb-8"
          />

          {/* Brand Results */}
          <section className="mb-10">
            <h2 className="mb-4 font-heading text-xl font-bold text-[#111111]">
              Organic Brand Results ({result?.totalBrands ?? 0})
            </h2>
            {result && result.brands.length > 0 ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {result.brands.map((brand) => (
                  <BrandCard
                    key={brand.id}
                    brand={brand}
                    fromSearchQuery={debouncedQuery.trim()}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-8 text-center text-sm text-[#6B7280]">
                No matching brands found for your criteria.
              </div>
            )}
          </section>

          {/* Product Results */}
          <section>
            <h2 className="mb-4 font-heading text-xl font-bold text-[#111111]">
              Organic Product Results ({result?.totalProducts ?? 0})
            </h2>
            {result && result.products.length > 0 ? (
              <>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {result.products.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      fromSearchQuery={debouncedQuery.trim()}
                    />
                  ))}
                </div>

                {/* Pagination */}
                {result.totalPages > 1 && (
                  <div className="mt-8 flex items-center justify-center gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      ← Previous
                    </Button>
                    <span className="text-xs font-medium text-[#6B7280]">
                      Page {result.page} of {result.totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= result.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next →
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-2xl border border-[#E2E5EB] bg-white p-10 text-center">
                <p className="mb-4 text-sm text-[#6B7280]">
                  No matching products found. Try adjusting your search query or filters.
                </p>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    setDebouncedQuery("");
                    resetFilters();
                  }}
                >
                  Clear Search &amp; Filters
                </Button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1280px] px-5 py-12 text-sm text-[#6B7280]">
          Loading search interface...
        </div>
      }
    >
      <SearchResultsInner />
    </Suspense>
  );
}
