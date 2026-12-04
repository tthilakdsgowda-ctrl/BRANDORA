"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Globe2, ShieldCheck, Tag } from "lucide-react";
import { formatAdCurrency } from "@/lib/advertising/config";

export interface PublicAffiliateProduct {
  id: string;
  productName: string;
  productDescription: string;
  productImage: string | null;
  priceCents: number;
  currency: string;
  availability: string;
  countryCode?: string;
  commissionNote: string;
  merchantName: string;
  merchantDomain: string;
  merchantWebsite?: string;
  merchantCountry?: string;
  networkName: string;
  disclosureText: string;
  externalCheckoutNotice?: string;
  redirectUrl: string | null;
  destinationUrl: string;
  lastUpdatedAt: string;
}

/**
 * Displays approved live affiliate partner offers with mandatory clear disclosure,
 * country-appropriate retailer filtering, authentic external merchant checkout notices,
 * and customer affiliate tracking opt-out support.
 */
export function AffiliateProductShelf({
  query = "",
  category = "",
  productId = "",
  country = "",
  trending = false,
  deals = false,
  title = "Participating Affiliate Retailers",
  sourceTag = "discovery",
  className = "",
}: {
  query?: string;
  category?: string;
  productId?: string;
  country?: string;
  trending?: boolean;
  deals?: boolean;
  title?: string;
  sourceTag?: string;
  className?: string;
}) {
  const [items, setItems] = useState<PublicAffiliateProduct[]>([]);
  const [selectedCountry, setSelectedCountry] = useState(country);
  const [optedOut, setOptedOut] = useState(false);

  useEffect(() => {
    fetch("/api/affiliate/privacy")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { optedOut?: boolean } | null) => {
        if (typeof j?.optedOut === "boolean") setOptedOut(j.optedOut);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams();
    if (query.trim()) qs.set("q", query.trim());
    if (category && category !== "All") qs.set("category", category);
    if (productId) qs.set("productId", productId);
    if (selectedCountry.trim()) qs.set("country", selectedCountry.trim());
    if (trending) qs.set("trending", "true");
    if (deals) qs.set("deals", "true");
    qs.set("limit", "4");

    fetch(`/api/affiliate/products?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { products?: PublicAffiliateProduct[] } | null) => {
        if (!active || !json?.products) return;
        setItems(json.products);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [query, category, productId, selectedCountry, trending, deals]);

  const toggleOptOut = async () => {
    const next = !optedOut;
    const res = await fetch("/api/affiliate/privacy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ optOut: next }),
    });
    if (res.ok) setOptedOut(next);
  };

  if (items.length === 0) return null;

  return (
    <section
      aria-label={title}
      className={`rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-5 space-y-4 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#315CF5]">
              <Tag className="h-3 w-3" aria-hidden="true" />
              Affiliate Partner Links
            </span>
            <h2 className="font-heading text-base font-bold text-[#111111]">
              {title}
            </h2>
          </div>
          <p className="text-[11px] text-[#6B7280]">
            {items[0]?.disclosureText ??
              "Affiliate Disclosure: BRANDORA may earn a commission on qualifying purchases."}{" "}
            <strong className="text-[#111111]">
              Checkout happens directly on the participating merchant’s official website — BRANDORA does not process this purchase.
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Retailer country filter"
            value={selectedCountry}
            onChange={(e) => setSelectedCountry(e.target.value)}
            className="h-8 rounded-lg border border-[#E2E5EB] bg-white px-2.5 text-xs"
          >
            <option value="">All Regions</option>
            <option value="US">United States</option>
            <option value="IN">India</option>
            <option value="UK">United Kingdom</option>
            <option value="DE">Germany</option>
            <option value="JP">Japan</option>
          </select>
          <button
            type="button"
            onClick={() => void toggleOptOut()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5EB] bg-white px-2.5 py-1.5 text-[11px] text-[#4B5563] hover:border-[#111111]"
          >
            <ShieldCheck className="h-3 w-3 text-[#315CF5]" />
            {optedOut ? "Tracking Opted Out" : "Opt Out Tracking"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => {
          const href = item.redirectUrl
            ? `${item.redirectUrl}?src=${encodeURIComponent(sourceTag)}${
                selectedCountry ? `&country=${encodeURIComponent(selectedCountry)}` : ""
              }`
            : item.destinationUrl;
          return (
            <article
              key={item.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-[#E2E5EB] bg-white p-4"
            >
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-[#6B7280]">
                  <span className="font-semibold text-[#111111]">
                    {item.merchantName}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Globe2 className="h-3 w-3" />
                    {item.merchantCountry || item.countryCode || "Global"}
                  </span>
                </div>
                <h3 className="font-heading text-sm font-bold text-[#111111]">
                  {item.productName}
                </h3>
                {item.productDescription && (
                  <p className="mt-1 line-clamp-2 text-xs text-[#6B7280]">
                    {item.productDescription}
                  </p>
                )}
                <p className="mt-1.5 text-[10px] text-[#6B7280]">
                  Via {item.networkName} · External Merchant Checkout
                </p>
              </div>

              <div className="space-y-2 border-t border-[#ECEEF2] pt-2.5">
                <div className="flex items-baseline justify-between">
                  <span className="font-heading text-base font-bold text-[#111111]">
                    {formatAdCurrency(item.priceCents, item.currency)}
                  </span>
                  <span className="text-[11px] capitalize text-[#6B7280]">
                    {item.availability.replace("_", " ")}
                  </span>
                </div>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#111111] px-3 py-2 text-xs font-medium text-white hover:bg-[#315CF5]"
                >
                  Shop on {item.merchantDomain || item.merchantName}
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </article>
          );
        })}
      </div>

      <div className="flex justify-end text-[11px] text-[#6B7280]">
        <Link href="/legal/affiliate-disclosure" className="underline hover:text-[#111111]">
          Read full BRANDORA Affiliate Disclosure &amp; Privacy Notice
        </Link>
      </div>
    </section>
  );
}
