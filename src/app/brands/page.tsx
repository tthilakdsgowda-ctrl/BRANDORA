"use client";

import React, { useMemo, useState } from "react";
import { BRANDS, CATEGORIES } from "@/data/catalog";
import { BrandCard } from "@/components/BrandCard";
import { FilterBar } from "@/components/FilterBar";
import { Button } from "@/components/ui/Button";
import { SponsoredAdSlot } from "@/components/SponsoredAdSlot";

export default function BrandsDirectoryPage() {
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("All");
  const [category, setCategory] = useState("All");
  const [sampleVerifiedOnly, setSampleVerifiedOnly] = useState(false);

  const countries = useMemo(
    () => ["All", ...Array.from(new Set(BRANDS.map((b) => b.country)))],
    []
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BRANDS.filter((b) => {
      if (
        q &&
        !(b.name + b.tagline + b.country + b.category)
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      if (country !== "All" && b.country !== country) return false;
      if (category !== "All" && b.category !== category) return false;
      if (sampleVerifiedOnly && !b.sampleVerified) return false;
      return true;
    });
  }, [query, country, category, sampleVerifiedOnly]);

  const hasActiveFilters =
    query !== "" ||
    country !== "All" ||
    category !== "All" ||
    sampleVerifiedOnly;

  const resetFilters = () => {
    setQuery("");
    setCountry("All");
    setCategory("All");
    setSampleVerifiedOnly(false);
  };

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-12 sm:px-7">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
            Global Directory
          </p>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-[#111111]">
            Explore Brands
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Browse illustrative sample brands across {countries.length - 1} countries and {CATEGORIES.length} categories.
          </p>
        </div>
        <span className="rounded-full border border-[#E2E5EB] bg-[#F5F6F8] px-3 py-1 text-xs font-medium text-[#6B7280]">
          {filtered.length} brands shown
        </span>
      </div>

      <FilterBar hasActiveFilters={hasActiveFilters} onReset={resetFilters}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter brands by name, country, or keyword..."
          aria-label="Filter brands by keyword"
          className="h-10 min-w-[220px] flex-1 rounded-[10px] border border-[#E2E5EB] bg-white px-3.5 text-sm text-[#111111] focus:border-[#315CF5] focus:outline-none"
        />
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          aria-label="Filter by country"
          className="h-10 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm text-[#111111] focus:border-[#315CF5] focus:outline-none"
        >
          {countries.map((c) => (
            <option key={c} value={c}>
              Country: {c}
            </option>
          ))}
        </select>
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
        <label className="inline-flex cursor-pointer items-center gap-2 px-1 text-[13px] font-medium text-[#111111]">
          <input
            type="checkbox"
            checked={sampleVerifiedOnly}
            onChange={(e) => setSampleVerifiedOnly(e.target.checked)}
            className="h-4 w-4 rounded border-[#CBD0D9] text-[#315CF5]"
          />
          Sample Verified Only
        </label>
      </FilterBar>

      {filtered.length > 0 ? (
        <div className="space-y-8">
          <SponsoredAdSlot placement="brand" />
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((brand) => (
              <BrandCard key={brand.id} brand={brand} />
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-12 text-center">
          <h2 className="mb-2 font-heading text-lg font-bold text-[#111111]">
            No brands match your filters
          </h2>
          <p className="mb-5 text-sm text-[#6B7280]">
            Try clearing your country, category, or search term filters.
          </p>
          <Button variant="secondary" onClick={resetFilters}>
            Reset Filters
          </Button>
        </div>
      )}
    </div>
  );
}
