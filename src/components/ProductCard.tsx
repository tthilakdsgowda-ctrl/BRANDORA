"use client";

import React from "react";
import Link from "next/link";
import { ExternalLink, Heart, Star } from "lucide-react";
import type { Product } from "@/types/brandora";
import { formatUsd, getBrandById } from "@/data/catalog";
import { useFavorites } from "@/context/FavoritesContext";
import { ProductArt } from "@/components/ui/ProductArt";
import { DealBadge } from "@/components/ui/Badge";
import { trackDiscoveryEvent } from "@/lib/analytics/trackClient";

export function ProductCard({
  product,
  fromSearchQuery,
}: {
  product: Product;
  fromSearchQuery?: string;
}) {
  const brand = getBrandById(product.brandId);
  const { savedProducts, toggleSavedProduct, hydrated } = useFavorites();
  const isSaved = hydrated && savedProducts.includes(product.id);
  const savings =
    product.originalPrice && product.originalPrice > product.price
      ? product.originalPrice - product.price
      : 0;
  const storeUrl = product.officialStoreUrl || brand?.officialUrl || "#";

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#E2E5EB] bg-white transition-all hover:-translate-y-0.5 hover:border-[#CBD0D9] hover:shadow-card">
      <div className="relative aspect-[4/3] border-b border-[#ECEEF2] bg-[#F5F6F8] p-5">
        <Link
          href={`/products/${product.slug}`}
          onClick={() => {
            if (fromSearchQuery) {
              trackDiscoveryEvent({
                eventType: "search_result_click",
                searchQuery: fromSearchQuery,
                productId: product.id,
              });
            }
          }}
          className="flex h-full w-full items-center justify-center focus-ring rounded-xl"
          aria-label={`View ${product.title}`}
        >
          <div className="h-[76%] w-[76%] transition-transform duration-200 group-hover:scale-105">
            <ProductArt type={product.artType} />
          </div>
        </Link>
        {savings > 0 && (
          <div className="absolute left-3 top-3">
            <DealBadge>Save {formatUsd(savings)}</DealBadge>
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            toggleSavedProduct(product.id);
            trackDiscoveryEvent({
              eventType: "favourite_action",
              productId: product.id,
              metadata: { action: isSaved ? "remove" : "add" },
            });
          }}
          aria-label={
            isSaved
              ? `Remove ${product.title} from favourites`
              : `Save ${product.title} to favourites`
          }
          aria-pressed={isSaved}
          className={`absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border transition-colors focus-ring ${
            isSaved
              ? "border-[#315CF5] bg-[#EEF2FF] text-[#315CF5]"
              : "border-[#E2E5EB] bg-white/95 text-[#111111] hover:border-[#CBD0D9]"
          }`}
        >
          <Heart
            className={`h-4 w-4 ${isSaved ? "fill-[#315CF5]" : ""}`}
            aria-hidden="true"
          />
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <div className="flex items-center justify-between gap-2 text-xs">
          {brand ? (
            <Link
              href={`/brands/${brand.slug}`}
              className="font-medium text-[#315CF5] hover:underline focus-ring rounded"
            >
              {brand.name}
            </Link>
          ) : (
            <span className="text-[#6B7280]">{product.category}</span>
          )}
          <span className="inline-flex items-center gap-1 text-[#6B7280]">
            <Star className="h-3 w-3 fill-[#C9A45C] text-[#C9A45C]" aria-hidden="true" />
            {product.rating.toFixed(1)} ({product.reviewCount})
          </span>
        </div>

        <Link
          href={`/products/${product.slug}`}
          className="font-heading text-[15px] font-semibold leading-snug text-[#111111] hover:text-[#315CF5] transition-colors focus-ring rounded"
        >
          {product.title}
        </Link>

        <div className="mt-1 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5">
            <span className="font-heading text-[17px] font-bold text-[#111111]">
              {formatUsd(product.price)}
            </span>
            <span className="text-[11px] font-medium text-[#6B7280]">
              {product.currency}
            </span>
            {savings > 0 && product.originalPrice && (
              <span className="text-[12.5px] text-[#9CA3AF] line-through">
                {formatUsd(product.originalPrice)}
              </span>
            )}
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
              product.availability === "In Stock"
                ? "bg-emerald-50 text-emerald-700"
                : "bg-[#FAF6EE] text-[#9E7935]"
            }`}
          >
            {product.availability}
          </span>
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-[#ECEEF2] pt-2.5 text-xs">
          <Link
            href={`/products/${product.slug}`}
            className="font-medium text-[#6B7280] hover:text-[#111111]"
          >
            {product.offers.length > 1
              ? `Compare ${product.offers.length} offers`
              : "View Details"}
          </Link>
          <a
            href={storeUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              trackDiscoveryEvent({
                eventType: "official_website_click",
                productId: product.id,
                brandId: brand?.id,
              })
            }
            className="inline-flex items-center gap-1 font-medium text-[#315CF5] hover:text-[#244CE0]"
          >
            Official Store
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
}
