"use client";

import React, { useEffect, useState } from "react";
import { LinkButton } from "@/components/ui/Button";
import { SponsoredBadge } from "@/components/ui/Badge";
import {
  ADVERTISING_POLICIES,
  DEFAULT_AD_PRICING,
  formatAdCurrency,
  PLACEMENT_METADATA,
  type AdPricingConfig,
} from "@/lib/advertising/config";

export default function AdvertisePage() {
  const [pricing, setPricing] = useState<AdPricingConfig[]>(DEFAULT_AD_PRICING);

  useEffect(() => {
    fetch("/api/advertising/pricing")
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { pricing?: AdPricingConfig[] } | null) => {
        if (json?.pricing && json.pricing.length > 0) {
          setPricing(json.pricing);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="mx-auto max-w-[1280px] space-y-12 px-5 py-12 sm:px-7">
      {/* Hero Banner */}
      <section className="grid grid-cols-1 items-center gap-8 rounded-2xl bg-[#0B0D12] p-8 text-white sm:p-11 lg:grid-cols-[1.25fr_0.75fr]">
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#C9A45C]">
            BRANDORA Global Advertising Network
          </p>
          <h1 className="mb-4 font-heading text-3xl sm:text-4xl font-bold leading-tight text-white">
            Promote across all 8 BRANDORA discovery surfaces with full transparency.
          </h1>
          <p className="mb-6 max-w-xl text-[15px] leading-relaxed text-[#9CA3AF]">
            Register as a verified advertiser, build targeted campaigns across Homepage, Search, Community, Country, and B2B Network placements, pay via server-verified billing, and monitor real deduplicated analytics.
          </p>
          <div className="flex flex-wrap gap-3">
            <LinkButton href="/dashboard/advertising" variant="primary" size="lg">
              Open Self-Service Ad Manager
            </LinkButton>
            <LinkButton href="/pricing" variant="gold" size="lg">
              Compare All Plans
            </LinkButton>
          </div>
        </div>

        <div className="rounded-2xl border border-[#2A3040] bg-[#161A23] p-6">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#C9A45C]">
            Network Safeguards &amp; Policies
          </p>
          <ul className="space-y-3 text-sm text-[#D1D5DB]">
            <li className="flex justify-between border-b border-[#2A3040] pb-2">
              <span>Sponsored Labeling</span>
              <strong className="text-white">100% Disclosed</strong>
            </li>
            <li className="flex justify-between border-b border-[#2A3040] pb-2">
              <span>Payment &amp; Webhooks</span>
              <strong className="text-white">Idempotent Server-Verified</strong>
            </li>
            <li className="flex justify-between border-b border-[#2A3040] pb-2">
              <span>Organic Search Protection</span>
              <strong className="text-white">Zero Ranking Bias</strong>
            </li>
            <li className="flex justify-between">
              <span>Traffic Privacy</span>
              <strong className="text-white">Aggregated Non-PII Metrics</strong>
            </li>
          </ul>
        </div>
      </section>

      {/* 8 Network Placements Summary */}
      <section>
        <div className="mb-5">
          <h2 className="font-heading text-2xl font-bold text-[#111111]">
            Configurable Advertising Placements
          </h2>
          <p className="mt-1 text-sm text-[#6B7280]">
            Every paid placement is independently controlled by administrators and clearly marked Sponsored.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(PLACEMENT_METADATA).map(([key, meta]) => (
            <div key={key} className="rounded-xl border border-[#E2E5EB] bg-white p-4">
              <div className="mb-2 flex items-center justify-between">
                <SponsoredBadge />
                <span className="text-[11px] font-mono text-[#6B7280]">{key}</span>
              </div>
              <h3 className="font-heading text-sm font-bold text-[#111111]">{meta.label}</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">{meta.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Live Configurable Formats & Pricing */}
      <section>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-heading text-2xl font-bold text-[#111111]">
              Live Formats &amp; Admin-Configured Rates
            </h2>
            <p className="mt-1 text-sm text-[#6B7280]">
              Default MVP pricing uses flat-rate placements; administrators can also configure CPC or CPM billing and country overrides.
            </p>
          </div>
          <LinkButton href="/dashboard/advertising" variant="outline" size="sm">
            Register &amp; Create Campaign →
          </LinkButton>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {pricing.map((fmt) => (
            <div
              key={fmt.format_key}
              className="flex flex-col rounded-2xl border border-[#E2E5EB] bg-white p-6"
            >
              <div className="mb-3 flex items-center justify-between">
                <SponsoredBadge />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  {fmt.placement} · {fmt.pricing_model ?? "flat_rate"}
                </span>
              </div>
              <h3 className="mb-2 font-heading text-lg font-bold text-[#111111]">
                {fmt.label}
              </h3>
              <p className="mb-5 text-sm leading-relaxed text-[#6B7280]">
                {fmt.description}
              </p>
              <div className="mt-auto flex items-baseline justify-between border-t border-[#ECEEF2] pt-4">
                <div>
                  <p className="font-heading text-xl font-bold text-[#111111]">
                    {fmt.is_custom
                      ? `From ${formatAdCurrency(fmt.base_price_cents, fmt.currency)}`
                      : `${formatAdCurrency(fmt.base_price_cents, fmt.currency)} / ${fmt.billing_unit}`}
                  </p>
                  {fmt.pricing_model === "cpc" && fmt.cpc_cents && (
                    <p className="text-[11px] text-[#6B7280]">
                      CPC rate: {formatAdCurrency(fmt.cpc_cents, fmt.currency)} / click
                    </p>
                  )}
                  {fmt.pricing_model === "cpm" && fmt.cpm_cents && (
                    <p className="text-[11px] text-[#6B7280]">
                      CPM rate: {formatAdCurrency(fmt.cpm_cents, fmt.currency)} / 1k imp
                    </p>
                  )}
                </div>
                <LinkButton href="/dashboard/advertising" variant="secondary" size="sm">
                  Launch
                </LinkButton>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Advertising Policies */}
      <section className="rounded-2xl border border-[#E2E5EB] bg-white p-7">
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
          Compliance &amp; Moderation Standards
        </p>
        <h2 className="mb-4 font-heading text-2xl font-bold text-[#111111]">
          BRANDORA Advertising Terms &amp; Policies
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ADVERTISING_POLICIES.map((pol) => (
            <div
              key={pol.code}
              className="rounded-xl border border-[#ECEEF2] bg-[#F5F6F8] p-4"
            >
              <h3 className="font-heading text-sm font-bold text-[#111111]">
                {pol.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
                {pol.detail}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
