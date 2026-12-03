"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink, Star } from "lucide-react";
import type { Brand } from "@/types/brandora";
import { useFavorites } from "@/context/FavoritesContext";
import { SampleVerifiedBadge, SponsoredBadge } from "@/components/ui/Badge";
import { trackDiscoveryEvent } from "@/lib/analytics/trackClient";

interface BrandCardProps {
  brand: Brand;
  showSponsoredBadge?: boolean;
  fromSearchQuery?: string;
}

export function BrandCard({
  brand,
  showSponsoredBadge = false,
  fromSearchQuery,
}: BrandCardProps) {
  const { favouriteBrands, toggleFavouriteBrand, hydrated } = useFavorites();
  const isFav = hydrated && favouriteBrands.includes(brand.id);

  return (
    <article className="group flex flex-col justify-between gap-4 rounded-2xl border border-[#E2E5EB] bg-white p-5 transition-all hover:-translate-y-0.5 hover:border-[#CBD0D9] hover:shadow-card">
      <div>
        <div className="mb-3 flex items-start justify-between gap-3">
          <Link
            href={`/brands/${brand.slug}`}
            onClick={() => {
              if (fromSearchQuery) {
                trackDiscoveryEvent({
                  eventType: "search_result_click",
                  searchQuery: fromSearchQuery,
                  brandId: brand.id,
                });
              }
            }}
            className="flex items-center gap-3.5 focus-ring rounded-lg"
          >
            <div
              className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border border-[#ECEEF2] bg-[#F5F6F8] font-heading text-lg font-extrabold tracking-tight"
              style={{ color: brand.accent }}
            >
              {brand.monogram}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-heading text-base font-bold text-[#111111] group-hover:text-[#315CF5] transition-colors">
                  {brand.name}
                </h3>
                {brand.sampleVerified ? (
                  <SampleVerifiedBadge />
                ) : (
                  <span className="rounded-full bg-[#F5F6F8] px-2 py-0.5 text-[10.5px] font-medium text-[#6B7280]">
                    Standard
                  </span>
                )}
              </div>
              <p className="text-xs text-[#6B7280]">
                {brand.country} · {brand.category}
              </p>
            </div>
          </Link>
          {showSponsoredBadge && brand.isSponsored && <SponsoredBadge />}
        </div>

        <p className="text-[13.5px] leading-relaxed text-[#6B7280]">
          {brand.tagline}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEEF2] pt-3 text-xs">
        <a
          href={brand.officialUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackDiscoveryEvent({
              eventType: "official_website_click",
              brandId: brand.id,
            })
          }
          className="inline-flex items-center gap-1 font-medium text-[#6B7280] hover:text-[#111111]"
        >
          Official Website
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              toggleFavouriteBrand(brand.id);
              trackDiscoveryEvent({
                eventType: "favourite_action",
                brandId: brand.id,
                metadata: { action: isFav ? "remove" : "add" },
              });
            }}
            aria-pressed={isFav}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium transition-colors focus-ring ${
              isFav
                ? "bg-[#EEF2FF] text-[#315CF5]"
                : "text-[#6B7280] hover:bg-[#F5F6F8] hover:text-[#111111]"
            }`}
          >
            <Star
              className={`h-3.5 w-3.5 ${isFav ? "fill-[#315CF5]" : ""}`}
              aria-hidden="true"
            />
            {isFav ? "Saved" : "Follow"}
          </button>
          <Link
            href={`/brands/${brand.slug}`}
            className="inline-flex items-center gap-1 font-medium text-[#315CF5] hover:text-[#244CE0] focus-ring rounded"
          >
            Profile
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
