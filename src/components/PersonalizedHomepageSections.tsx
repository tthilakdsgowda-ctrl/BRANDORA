"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, EyeOff } from "lucide-react";
import { BRANDS, PRODUCTS, formatUsd } from "@/data/catalog";
import { useFavorites } from "@/context/FavoritesContext";

interface RecPayload {
  personalized: boolean;
  personalizationEnabled: boolean;
  brands: Array<{
    id: string;
    slug: string;
    name: string;
    country: string;
    tagline?: string;
    isSponsored?: boolean;
  }>;
  similarBrands: Array<{
    id: string;
    slug: string;
    name: string;
    country: string;
  }>;
  newDiscoveries: Array<{
    id: string;
    slug: string;
    name: string;
    country: string;
  }>;
  trendingProducts: Array<{
    id: string;
    slug: string;
    title: string;
    price: number;
    currency: string;
    isSponsored?: boolean;
  }>;
  similarProducts?: Array<{
    id: string;
    slug: string;
    title: string;
    price: number;
    currency: string;
  }>;
  followedBrands?: Array<{ id: string; slug: string; name: string; country: string }>;
  savedCollections?: Array<{ id: string; name: string; share_slug: string | null }>;
  products: Array<{
    id: string;
    slug: string;
    title: string;
    price: number;
    currency: string;
    isSponsored?: boolean;
  }>;
  popularCategories: Array<{
    id?: string;
    slug: string;
    name: string;
  }>;
  message?: string;
}

export function PersonalizedHomepageSections() {
  const [data, setData] = useState<RecPayload | null>(null);
  const { recentProductIds, favouriteBrands, hydrated } = useFavorites();

  useEffect(() => {
    let active = true;
    fetch("/api/customer/recommendations", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json) setData(json);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!data) return null;

  const recentlyViewed = hydrated
    ? recentProductIds
        .map((id) => PRODUCTS.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .slice(0, 4)
    : [];

  const followedList = hydrated
    ? favouriteBrands
        .map((id) => BRANDS.find((b) => b.id === id))
        .filter((b): b is NonNullable<typeof b> => Boolean(b))
        .slice(0, 4)
    : [];

  return (
    <section className="mx-auto max-w-[1280px] space-y-10 px-5 py-12 sm:px-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
            <Sparkles className="h-3.5 w-3.5" />
            AI Discovery Feed
          </p>
          <h2 className="font-heading text-2xl font-bold text-[#111111]">
            Recommended for You &amp; Fresh Discoveries
          </h2>
        </div>
        <Link
          href="/trends"
          className="text-xs font-semibold text-[#315CF5] hover:underline"
        >
          View Platform AI Trends →
        </Link>
      </div>

      {!data.personalizationEnabled && (
        <div className="flex items-center gap-2 rounded-xl border border-[#E2E5EB] bg-[#F5F6F8] px-4 py-3 text-xs text-[#6B7280]">
          <EyeOff className="h-4 w-4 shrink-0" />
          <span>
            {data.message || "Personalization is disabled in your Customer Dashboard privacy settings."}
          </span>
        </div>
      )}

      {data.personalizationEnabled && data.products.length > 0 && (
        <div>
          <h3 className="mb-3 font-heading text-base font-bold text-[#111111]">
            {data.personalized ? "Recommended for You" : "Curated Recommendations"}
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.products.map((prod) => (
              <Link
                key={prod.id}
                href={`/products/${prod.slug}`}
                className="rounded-xl border border-[#E2E5EB] bg-white p-4 transition hover:border-[#315CF5]"
              >
                <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                  <span>{prod.currency}</span>
                  {prod.isSponsored && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                      SPONSORED
                    </span>
                  )}
                </div>
                <p className="mt-1 font-heading text-sm font-bold text-[#111111]">
                  {prod.title}
                </p>
                <p className="mt-2 text-xs font-semibold text-[#315CF5]">
                  {formatUsd(prod.price)}
                </p>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Similar Brands */}
        <div className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-5">
          <h3 className="font-heading text-sm font-bold text-[#111111]">
            Similar Brands to Explore
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            {data.similarBrands.map((b) => (
              <Link
                key={b.id}
                href={`/brands/${b.slug}`}
                className="flex items-center justify-between rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 hover:border-[#315CF5]"
              >
                <span className="font-semibold text-[#111111]">{b.name}</span>
                <span className="text-[#6B7280]">{b.country}</span>
              </Link>
            ))}
          </div>
        </div>

        {/* New Discoveries / Followed Brands */}
        <div className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-5">
          <h3 className="font-heading text-sm font-bold text-[#111111]">
            {followedList.length > 0 ? "Your Followed Brands" : "New Brand Discoveries"}
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            {(followedList.length > 0 ? followedList : data.newDiscoveries).map((b) => (
              <Link
                key={b.id}
                href={`/brands/${b.slug}`}
                className="flex items-center justify-between rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 hover:border-[#315CF5]"
              >
                <span className="font-semibold text-[#111111]">{b.name}</span>
                <span className="text-[#6B7280]">{b.country}</span>
              </Link>
            ))}
          </div>
          {followedList.length > 0 && (
            <Link href="/dashboard/customer" className="mt-3 inline-block text-[11px] font-semibold text-[#315CF5] underline">
              Manage Saved Collections &amp; Followed Brands →
            </Link>
          )}
        </div>

        {/* Popular Categories + Recently Viewed */}
        <div className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-5">
          <h3 className="font-heading text-sm font-bold text-[#111111]">
            {recentlyViewed.length > 0 ? "Recently Viewed" : "Popular Categories"}
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            {recentlyViewed.length > 0
              ? recentlyViewed.map((p) => (
                  <Link
                    key={p.id}
                    href={`/products/${p.slug}`}
                    className="flex items-center justify-between rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 hover:border-[#315CF5]"
                  >
                    <span className="font-semibold text-[#111111]">{p.title}</span>
                    <span className="text-[#315CF5]">{formatUsd(p.price)}</span>
                  </Link>
                ))
              : data.popularCategories.map((c) => (
                  <Link
                    key={c.slug}
                    href={`/categories/${c.slug}`}
                    className="flex items-center justify-between rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 hover:border-[#315CF5]"
                  >
                    <span className="font-semibold text-[#111111]">{c.name}</span>
                    <span className="text-[#6B7280]">Explore →</span>
                  </Link>
                ))}
          </div>
        </div>
      </div>

      {/* Trending Products, Similar Products & Saved Collections */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
          <h3 className="font-heading text-sm font-bold text-[#111111]">Trending Products</h3>
          <div className="mt-3 space-y-2 text-xs">
            {(data.trendingProducts ?? []).slice(0, 4).map((p) => (
              <Link
                key={p.id}
                href={`/products/${p.slug}`}
                className="flex items-center justify-between rounded-lg border border-[#E2E5EB] px-3 py-2 hover:border-[#315CF5]"
              >
                <span className="font-medium text-[#111111]">{p.title}</span>
                <span className="font-semibold text-[#315CF5]">{formatUsd(p.price)}</span>
              </Link>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
          <h3 className="font-heading text-sm font-bold text-[#111111]">Similar Products</h3>
          <div className="mt-3 space-y-2 text-xs">
            {(data.similarProducts ?? data.products).slice(0, 4).map((p) => (
              <Link
                key={p.id}
                href={`/products/${p.slug}`}
                className="flex items-center justify-between rounded-lg border border-[#E2E5EB] px-3 py-2 hover:border-[#315CF5]"
              >
                <span className="font-medium text-[#111111]">{p.title}</span>
                <span className="font-semibold text-[#315CF5]">{formatUsd(p.price)}</span>
              </Link>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
          <h3 className="font-heading text-sm font-bold text-[#111111]">Saved Collections &amp; Categories</h3>
          <div className="mt-3 space-y-2 text-xs">
            {(data.savedCollections ?? []).length > 0
              ? (data.savedCollections ?? []).map((col) => (
                  <Link
                    key={col.id}
                    href={col.share_slug ? `/collections/${col.share_slug}` : "/dashboard/customer"}
                    className="flex items-center justify-between rounded-lg border border-[#E2E5EB] px-3 py-2 hover:border-[#315CF5]"
                  >
                    <span className="font-medium text-[#111111]">{col.name}</span>
                    <span className="text-[#315CF5]">Open →</span>
                  </Link>
                ))
              : data.popularCategories.slice(0, 4).map((c) => (
                  <Link
                    key={c.slug}
                    href={`/categories/${c.slug}`}
                    className="flex items-center justify-between rounded-lg border border-[#E2E5EB] px-3 py-2 hover:border-[#315CF5]"
                  >
                    <span className="font-medium text-[#111111]">{c.name}</span>
                    <span className="text-[#6B7280]">Category →</span>
                  </Link>
                ))}
          </div>
        </div>
      </div>
    </section>
  );
}
