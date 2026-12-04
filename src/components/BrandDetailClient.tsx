"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { ExternalLink, Star } from "lucide-react";
import type { Brand, Product } from "@/types/brandora";
import { useFavorites } from "@/context/FavoritesContext";
import { ProductCard } from "@/components/ProductCard";
import { Button, LinkButton } from "@/components/ui/Button";
import { SampleVerifiedBadge, SponsoredBadge } from "@/components/ui/Badge";
import { SocialShareBar } from "@/components/SocialShareBar";
import { trackDiscoveryEvent } from "@/lib/analytics/trackClient";

export function BrandDetailClient({
  brand,
  products,
}: {
  brand: Brand;
  products: Product[];
}) {
  const { favouriteBrands, toggleFavouriteBrand, recordBrandView, hydrated } =
    useFavorites();
  const isFav = hydrated && favouriteBrands.includes(brand.id);

  useEffect(() => {
    recordBrandView(brand.id);
    trackDiscoveryEvent({ eventType: "brand_view", brandId: brand.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brand.id]);

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-8 sm:px-7">
      <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-[13px] text-[#6B7280]">
        <Link href="/" className="text-[#315CF5] hover:underline">Home</Link>
        <span>/</span>
        <Link href="/brands" className="text-[#315CF5] hover:underline">Brands</Link>
        <span>/</span>
        <Link
          href={`/categories/${brand.category.toLowerCase()}`}
          className="text-[#315CF5] hover:underline"
        >
          {brand.category}
        </Link>
        <span>/</span>
        <span className="font-medium text-[#111111]" aria-current="page">{brand.name}</span>
      </nav>

      {/* Brand Cover + Identity Header */}
      <section className="mb-10 overflow-hidden rounded-2xl border border-[#E2E5EB] bg-white">
        <div
          className={`flex h-48 sm:h-56 items-end justify-between bg-gradient-to-br ${brand.coverGradient} p-6 sm:p-8 text-white`}
        >
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/75">
            Sample Directory · Est. {brand.founded} · {brand.country}
          </span>
          {brand.isSponsored && <SponsoredBadge />}
        </div>

        <div className="px-6 pb-7 sm:px-8">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-4">
              <div
                className="-mt-10 flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-white bg-[#F5F6F8] font-heading text-2xl font-extrabold shadow-card"
                style={{ color: brand.accent }}
              >
                {brand.monogram}
              </div>
              <div className="pt-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#111111]">
                    {brand.name}
                  </h1>
                  {brand.sampleVerified ? (
                    <SampleVerifiedBadge label="Sample Verified" />
                  ) : (
                    <span className="rounded-full border border-[#E2E5EB] bg-[#F5F6F8] px-2.5 py-0.5 text-[11px] font-medium text-[#6B7280]">
                      Standard Sample Listing
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-sm text-[#6B7280]">
                  {brand.category} · Origin: {brand.country} · {brand.followers} sample followers
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="secondary"
                onClick={() => toggleFavouriteBrand(brand.id)}
                aria-pressed={isFav}
              >
                <Star
                  className={`h-4 w-4 ${isFav ? "fill-[#315CF5] text-[#315CF5]" : ""}`}
                  aria-hidden="true"
                />
                {isFav ? "Following Brand" : "Follow Brand"}
              </Button>
              <LinkButton href={brand.officialUrl} variant="primary" external>
                Visit Official Storefront
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </LinkButton>
            </div>
          </div>

          <p className="mb-5 max-w-3xl text-[15px] leading-relaxed text-[#6B7280]">
            {brand.description}
          </p>

          <div className="mb-5">
            <SocialShareBar
              path={`/brands/${brand.slug}`}
              title={`${brand.name} — Verified Brand Profile on BRANDORA`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t border-[#ECEEF2] pt-4 text-xs text-[#6B7280]">
            <span>
              Sample URL:{" "}
              <a
                href={brand.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#315CF5] hover:underline"
              >
                {brand.officialUrl.replace("https://", "")}
              </a>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span>Social:</span>
              <a
                href={brand.social.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-[#E2E5EB] bg-[#F5F6F8] px-2.5 py-0.5 font-medium text-[#111111] hover:border-[#CBD0D9]"
              >
                Instagram ↗
              </a>
              <a
                href={brand.social.x}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-[#E2E5EB] bg-[#F5F6F8] px-2.5 py-0.5 font-medium text-[#111111] hover:border-[#CBD0D9]"
              >
                X ↗
              </a>
              <a
                href={brand.social.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-[#E2E5EB] bg-[#F5F6F8] px-2.5 py-0.5 font-medium text-[#111111] hover:border-[#CBD0D9]"
              >
                LinkedIn ↗
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Product Collection */}
      <section>
        <h2 className="mb-5 font-heading text-2xl font-bold text-[#111111]">
          Product Collection ({products.length})
        </h2>
        {products.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-10 text-center text-sm text-[#6B7280]">
            No sample products listed for this brand yet.
          </div>
        )}
      </section>
    </div>
  );
}
