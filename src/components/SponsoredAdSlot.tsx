"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { SponsoredBadge } from "@/components/ui/Badge";
import { trackAdClick, trackAdImpression } from "@/lib/analytics/trackClient";
import type { AdPlacement } from "@/lib/advertising/config";

export interface LiveAdvertisement {
  id: string;
  campaign_id: string;
  brand_id: string;
  format: string;
  placement: AdPlacement;
  headline: string;
  description?: string;
  cta_label?: string;
  creative_url: string | null;
  target_url: string;
  is_sponsored: boolean;
  brands?: {
    id: string;
    slug: string;
    name: string;
    tagline?: string;
    country?: string;
    logo_url?: string | null;
  } | null;
}

const SLOT_TITLES: Record<AdPlacement, string> = {
  homepage: "Sponsored Homepage Partner",
  category: "Sponsored Category Spotlight",
  search: "Sponsored Search Placement",
  product: "Sponsored Product Spotlight",
  brand: "Sponsored Directory Partner",
};

/**
 * Reusable live SPONSORED placement widget.
 * Fetches strictly active, paid, and admin-approved campaigns from /api/advertisements.
 * Always visibly labeled SPONSORED and isolated from organic results.
 */
export function SponsoredAdSlot({
  placement,
  title,
  className = "",
}: {
  placement: AdPlacement;
  title?: string;
  className?: string;
}) {
  const [ads, setAds] = useState<LiveAdvertisement[]>([]);
  const trackedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    fetch(`/api/advertisements?placement=${encodeURIComponent(placement)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { advertisements?: LiveAdvertisement[] } | null) => {
        if (!active || !data?.advertisements) return;
        setAds(data.advertisements);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [placement]);

  useEffect(() => {
    for (const ad of ads) {
      if (!trackedRef.current.has(ad.id)) {
        trackedRef.current.add(ad.id);
        trackAdImpression({
          advertisementId: ad.id,
          campaignId: ad.campaign_id,
          placement,
        });
      }
    }
  }, [ads, placement]);

  if (ads.length === 0) return null;

  return (
    <aside
      aria-label={title ?? SLOT_TITLES[placement]}
      className={`rounded-2xl border border-[#C9A45C]/50 bg-[#FAF6EE] p-5 ${className}`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SponsoredBadge />
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#9E7935]">
            {title ?? SLOT_TITLES[placement]} · Separate from Organic Results
          </span>
        </div>
        <Link
          href="/advertise"
          className="text-xs font-medium text-[#6B532B] hover:underline"
        >
          Advertise on BRANDORA →
        </Link>
      </div>

      <div
        className={`grid gap-4 ${
          ads.length > 1 ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"
        }`}
      >
        {ads.map((ad) => (
          <div
            key={ad.id}
            className="flex flex-col justify-between gap-4 rounded-xl border border-[#E6D6B8] bg-white p-4 sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-4 min-w-0">
              {ad.creative_url ? (
                <img
                  src={ad.creative_url}
                  alt={ad.headline}
                  className="h-16 w-24 shrink-0 rounded-lg border border-[#E2E5EB] object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FF] font-heading text-lg font-bold text-[#315CF5]">
                  {(ad.brands?.name ?? ad.headline).slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <SponsoredBadge />
                  {ad.brands?.name && (
                    <span className="text-xs font-medium text-[#6B7280]">
                      {ad.brands.name}
                    </span>
                  )}
                </div>
                <h3 className="truncate font-heading text-base font-bold text-[#111111]">
                  {ad.headline}
                </h3>
                {ad.description && (
                  <p className="mt-0.5 line-clamp-2 text-xs text-[#6B7280]">
                    {ad.description}
                  </p>
                )}
              </div>
            </div>

            <a
              href={ad.target_url}
              target="_blank"
              rel="noopener noreferrer sponsored"
              onClick={() =>
                trackAdClick({
                  advertisementId: ad.id,
                  campaignId: ad.campaign_id,
                  brandId: ad.brand_id,
                })
              }
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[10px] bg-[#111111] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#315CF5]"
            >
              {ad.cta_label || "Visit Official Site"}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        ))}
      </div>
    </aside>
  );
}
