"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Heart, Star } from "lucide-react";
import type { Brand, Product } from "@/types/brandora";
import { formatUsd } from "@/data/catalog";
import { useFavorites } from "@/context/FavoritesContext";
import { ProductArt } from "@/components/ui/ProductArt";
import { Button, LinkButton } from "@/components/ui/Button";
import { DealBadge, GoldBadge, SampleVerifiedBadge } from "@/components/ui/Badge";
import { AffiliateProductShelf } from "@/components/AffiliateProductShelf";
import { SimilarProductsSection } from "@/components/SimilarProductsSection";
import { SocialShareBar } from "@/components/SocialShareBar";
import { trackDiscoveryEvent } from "@/lib/analytics/trackClient";

const FINISH_LABELS = ["Obsidian Finish", "Cobalt Edition", "Champagne Detail"];

export function ProductDetailClient({
  product,
  brand,
}: {
  product: Product;
  brand: Brand;
}) {
  const [galleryIdx, setGalleryIdx] = useState(0);
  const { savedProducts, toggleSavedProduct, recordProductView, hydrated } =
    useFavorites();

  useEffect(() => {
    recordProductView(product.id);
    trackDiscoveryEvent({
      eventType: "product_view",
      productId: product.id,
      brandId: brand.id,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id]);

  const isSaved = hydrated && savedProducts.includes(product.id);
  const savings =
    product.originalPrice && product.originalPrice > product.price
      ? product.originalPrice - product.price
      : 0;
  const primaryOffer = product.offers[0];

  // Enforce strict same-variant grouping so mismatched variants are never compared together
  const primaryVariantSku = primaryOffer?.variantSku;
  const comparableOffers = primaryVariantSku
    ? product.offers.filter((o) => o.variantSku === primaryVariantSku)
    : product.offers;

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-9 sm:px-7">
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-[13px] text-[#6B7280]">
        <Link href="/products" className="text-[#315CF5] hover:underline">
          Products
        </Link>
        <span>/</span>
        <Link
          href={`/products?category=${encodeURIComponent(product.category)}`}
          className="text-[#315CF5] hover:underline"
        >
          {product.category}
        </Link>
        <span>/</span>
        <span className="text-[#111111]">{product.title}</span>
      </nav>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:items-start">
        {/* Studio Visual Gallery */}
        <div>
          <div className="mb-3.5 flex aspect-[4/3] items-center justify-center rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-8">
            <div className="h-[78%] w-[78%]">
              <ProductArt type={product.artType} variant={galleryIdx} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {FINISH_LABELS.map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => setGalleryIdx(idx)}
                className={`flex flex-col items-center gap-2 rounded-xl border-2 bg-[#F5F6F8] p-3 transition-colors focus-ring ${
                  galleryIdx === idx ? "border-[#315CF5]" : "border-[#E2E5EB]"
                }`}
              >
                <div className="h-10 w-14">
                  <ProductArt type={product.artType} variant={idx} />
                </div>
                <span className="text-[11.5px] font-medium text-[#111111]">
                  {label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Product Metadata, CTA & Exact-Variant Price Comparison */}
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2.5">
            <Link
              href={`/brands/${brand.slug}`}
              className="text-sm font-semibold text-[#315CF5] hover:underline"
            >
              {brand.name}
            </Link>
            {brand.sampleVerified && <SampleVerifiedBadge />}
            {product.availability === "In Stock" ? (
              <DealBadge>{product.availability}</DealBadge>
            ) : (
              <GoldBadge>{product.availability}</GoldBadge>
            )}
          </div>

          <h1 className="mb-3 font-heading text-3xl font-bold leading-tight text-[#111111]">
            {product.title}
          </h1>

          <div className="mb-5 flex flex-wrap items-baseline gap-3">
            <span className="font-heading text-3xl font-bold text-[#111111]">
              {formatUsd(product.price)}{" "}
              <span className="text-base font-medium text-[#6B7280]">
                {product.currency}
              </span>
            </span>
            {savings > 0 && product.originalPrice && (
              <span className="text-base text-[#9CA3AF] line-through">
                {formatUsd(product.originalPrice)}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[13px] text-[#6B7280]">
              <Star className="h-3.5 w-3.5 fill-[#C9A45C] text-[#C9A45C]" aria-hidden="true" />
              {product.rating.toFixed(1)} ({product.reviewCount} reviews)
            </span>
          </div>

          <p className="mb-5 text-[15px] leading-relaxed text-[#6B7280]">
            {product.description}
          </p>

          <div className="mb-6 flex flex-wrap gap-2">
            {product.specs.map((spec) => (
              <span
                key={spec}
                className="rounded-full border border-[#E2E5EB] bg-[#F5F6F8] px-3 py-1 text-xs font-medium text-[#111111]"
              >
                {spec}
              </span>
            ))}
          </div>

          <div className="mb-5">
            <SocialShareBar
              path={`/products/${product.slug}`}
              title={`${product.title} by ${brand.name} on BRANDORA`}
            />
          </div>

          <div className="mb-8 flex flex-wrap gap-3">
            <a
              href={primaryOffer?.url ?? product.officialStoreUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackDiscoveryEvent({
                  eventType: "official_website_click",
                  productId: product.id,
                  brandId: brand.id,
                })
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#315CF5] px-6 py-3 text-[15px] font-medium text-white transition-colors hover:bg-[#244CE0] focus-ring"
            >
              Visit Official Store
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => {
                toggleSavedProduct(product.id);
                trackDiscoveryEvent({
                  eventType: "favourite_action",
                  productId: product.id,
                  metadata: { action: isSaved ? "remove" : "add" },
                });
              }}
              aria-pressed={isSaved}
            >
              <Heart
                className={`h-4 w-4 ${isSaved ? "fill-[#315CF5] text-[#315CF5]" : ""}`}
                aria-hidden="true"
              />
              {isSaved ? "Saved to Wishlist" : "Save Product"}
            </Button>
          </div>

          {/* Exact-Variant Price Comparison */}
          <div className="overflow-hidden rounded-2xl border border-[#E2E5EB] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5EB] bg-[#F5F6F8] px-4 py-3.5">
              <div>
                <h2 className="font-heading text-sm font-bold text-[#111111]">
                  Price Comparison ({comparableOffers.length} verified seller
                  {comparableOffers.length === 1 ? "" : "s"})
                </h2>
                {primaryOffer && (
                  <p className="text-[11px] text-[#6B7280]">
                    Exact Variant: <strong>{primaryOffer.variantLabel}</strong> ({primaryOffer.variantSku}) · Different variants are never compared together.
                  </p>
                )}
              </div>
            </div>

            {comparableOffers.length > 1 ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8]/60 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      <th className="px-4 py-3">Seller</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Availability</th>
                      <th className="px-4 py-3">Last Updated</th>
                      <th className="px-4 py-3 text-right">Store</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparableOffers.map((offer) => (
                      <tr
                        key={offer.merchant}
                        className="border-b border-[#ECEEF2] last:border-none"
                      >
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-[#111111]">
                            {offer.merchant}
                          </div>
                          <span
                            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              offer.type === "Official Store"
                                ? "bg-[#EEF2FF] text-[#315CF5]"
                                : "bg-[#F5F6F8] text-[#6B7280]"
                            }`}
                          >
                            {offer.type}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-bold text-[#111111]">
                          {formatUsd(offer.price)} {offer.currency}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-emerald-700 font-medium">
                          {offer.availability}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#6B7280]">
                          {new Date(offer.lastUpdatedAt).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <LinkButton
                            href={offer.url}
                            variant={
                              offer.type === "Official Store"
                                ? "primary"
                                : "outline"
                            }
                            size="sm"
                            external
                          >
                            Visit ↗
                          </LinkButton>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 text-[13.5px] leading-relaxed text-[#6B7280]">
                Single verified source:{" "}
                <strong className="text-[#111111]">
                  {primaryOffer?.merchant ?? brand.name}
                </strong>{" "}
                ({formatUsd(product.price)} {product.currency} ·{" "}
                {primaryOffer?.availability ?? product.availability} · Updated{" "}
                {primaryOffer
                  ? new Date(primaryOffer.lastUpdatedAt).toLocaleDateString("en-US")
                  : "Recently"}
                ). No additional sellers are listed for this exact variant.
              </div>
            )}
          </div>
        </div>
      </div>

      <AffiliateProductShelf
        productId={product.id}
        title="Approved Affiliate Partner Offers"
        sourceTag="product_detail"
        className="mt-8"
      />

      <SimilarProductsSection productSlug={product.slug} />
    </div>
  );
}
