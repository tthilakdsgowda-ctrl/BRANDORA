"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { SponsoredBadge } from "@/components/ui/Badge";
import { trackAdClick, trackAdConversion, trackAdImpression } from "@/lib/analytics/trackClient";
import type { AdPlacement } from "@/lib/advertising/config";

export interface LiveAdvertisement {
  id: string;
  campaign_id: string;
  brand_id: string | null;
  format: string;
  placement: AdPlacement;
  headline: string;
  description?: string;
  cta_label?: string;
  creative_url: string | null;
  target_url: string;
  is_sponsored: boolean;
  disclosureLabel?: string;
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
  community: "Community Sponsored Post",
  country: "Country-Specific Sponsored Spotlight",
  business_network: "Business Network Sponsored Partner",
};

/**
 * Reusable live SPONSORED placement widget across all 8 BRANDORA ad slots.
 * Enforces session rotation / frequency capping hints, keeps Sponsored completely
 * isolated from organic results, and records deduplicated impressions, clicks & conversions.
 */
export function SponsoredAdSlot({
  placement,
  country,
  categoryId,
  title,
  showFallbackBanner = false,
  className = "",
}: {
  placement: AdPlacement;
  country?: string;
  categoryId?: string;
  title?: string;
  showFallbackBanner?: boolean;
  className?: string;
}) {
  const [ads, setAds] = useState<LiveAdvertisement[]>([]);
  const [loaded, setLoaded] = useState(false);
  const trackedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    let excludeIds = "";
    try {
      const seen = sessionStorage.getItem(`brandora_seen_ads_${placement}`);
      if (seen) excludeIds = seen;
    } catch {
      // sessionStorage optional
    }

    const params = new URLSearchParams({ placement });
    if (country) params.set("country", country);
    if (categoryId) params.set("categoryId", categoryId);
    if (excludeIds) params.set("excludeIds", excludeIds);

    fetch(`/api/advertisements?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { advertisements?: LiveAdvertisement[] } | null) => {
        if (!active) return;
        const list = data?.advertisements ?? [];
        setAds(list);
        setLoaded(true);
        if (list.length > 0) {
          try {
            const combined = Array.from(
              new Set([
                ...(excludeIds ? excludeIds.split(",") : []),
                ...list.map((a) => a.id),
              ])
            ).slice(-12);
            sessionStorage.setItem(`brandora_seen_ads_${placement}`, combined.join(","));
          } catch {
            // ignore storage limits
          }
        }
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [placement, country, categoryId]);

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

  if (ads.length === 0) {
    if (!loaded || !showFallbackBanner) return null;
    return (
      <aside
        aria-label={title ?? SLOT_TITLES[placement]}
        className={`rounded-2xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-5 py-4 text-xs text-[#6B7280] flex flex-wrap items-center justify-between gap-3 ${className}`}
      >
        <span>
          <strong>{SLOT_TITLES[placement]}</strong> · Open inventory available (strictly separated from organic discovery rankings).
        </span>
        <Link href="/advertise" className="font-semibold text-[#315CF5] hover:underline">
          Promote on BRANDORA →
        </Link>
      </aside>
    );
  }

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
              onClick={() => {
                trackAdClick({
                  advertisementId: ad.id,
                  campaignId: ad.campaign_id,
                  brandId: ad.brand_id ?? undefined,
                });
                trackAdConversion({
                  advertisementId: ad.id,
                  campaignId: ad.campaign_id,
                  conversionType: "official_site_visit",
                });
              }}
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
