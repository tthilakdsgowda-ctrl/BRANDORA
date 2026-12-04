import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { DEALS, PRODUCTS, formatUsd, getBrandById } from "@/data/catalog";
import { ProductArt } from "@/components/ui/ProductArt";
import { LinkButton } from "@/components/ui/Button";
import { DealBadge, SponsoredBadge } from "@/components/ui/Badge";
import { AffiliateProductShelf } from "@/components/AffiliateProductShelf";

export const metadata: Metadata = {
  title: "Curated Brand Deals & Partner Offers | BRANDORA",
  description:
    "Discover limited-time promotions, verified merchant offers, and transparently labeled sponsored deals across global brands.",
  alternates: { canonical: "/deals" },
};

export default function DealsPage() {
  return (
    <div className="mx-auto max-w-[1280px] px-5 py-12 sm:px-7">
      <div className="mb-8">
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
          Sample Promotional Feed
        </p>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-[#111111]">
          Deals &amp; Offers
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#6B7280]">
          Illustrative sample offers with expiration dates and direct store links. Paid placements display a visible{" "}
          <strong className="text-[#111111]">SPONSORED</strong> badge. These are sample listings, not live commercial discounts.
        </p>
      </div>

      <AffiliateProductShelf
        deals
        title="Partner Deals & Affiliate Offers"
        sourceTag="deals"
        className="mb-8"
      />

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {DEALS.map((deal) => {
          const product = PRODUCTS.find((p) => p.id === deal.productId);
          const brand = getBrandById(deal.brandId);
          if (!product || !brand) return null;

          return (
            <article
              key={deal.id}
              className="flex flex-col gap-3.5 rounded-2xl border border-[#E2E5EB] bg-white p-5 transition-shadow hover:shadow-card"
            >
              <div className="flex items-center justify-between gap-2">
                <DealBadge>{deal.label}</DealBadge>
                {deal.isSponsored ? (
                  <SponsoredBadge />
                ) : (
                  <span className="rounded-full bg-[#F5F6F8] px-2.5 py-0.5 text-[11px] font-medium text-[#6B7280]">
                    Sample Listing
                  </span>
                )}
              </div>

              <Link
                href={`/products/${product.slug}`}
                className="flex h-32 items-center justify-center rounded-xl border border-[#ECEEF2] bg-[#F5F6F8] p-4 focus-ring"
              >
                <div className="h-24 w-32">
                  <ProductArt type={product.artType} />
                </div>
              </Link>

              <div>
                <Link
                  href={`/brands/${brand.slug}`}
                  className="text-xs font-medium text-[#315CF5] hover:underline"
                >
                  {brand.name}
                </Link>
                <Link
                  href={`/products/${product.slug}`}
                  className="mt-0.5 block font-heading text-base font-bold text-[#111111] hover:text-[#315CF5]"
                >
                  {product.title}
                </Link>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="font-heading text-lg font-bold text-[#111111]">
                  {formatUsd(product.price)}
                </span>
                {product.originalPrice && (
                  <span className="text-sm text-[#9CA3AF] line-through">
                    {formatUsd(product.originalPrice)}
                  </span>
                )}
              </div>

              <p className="text-[13px] text-[#6B7280]">{deal.note}</p>

              <div className="flex items-center justify-between rounded-lg bg-[#F5F6F8] px-3 py-2 text-xs">
                <span className="text-[#6B7280]">
                  Code: <strong className="text-[#111111]">{deal.code}</strong>
                </span>
                <span className="font-semibold text-amber-700">
                  Expires {deal.expiresAt}
                </span>
              </div>

              <LinkButton
                href={brand.officialUrl}
                variant="primary"
                size="md"
                external
                className="mt-auto w-full"
              >
                Visit Sample Store
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </LinkButton>
            </article>
          );
        })}
      </div>
    </div>
  );
}
