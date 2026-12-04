"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Sparkles } from "lucide-react";
import { formatUsd } from "@/data/catalog";

interface SimilarProductItem {
  productId: string;
  slug: string;
  title: string;
  brandName: string;
  brandSlug: string;
  category: string;
  price: number;
  currency: string;
  availability: string;
  productPath: string;
  officialStoreUrl: string;
  similarityScore: number;
  sharedTraits: string[];
  isSponsored: boolean;
}

export function SimilarProductsSection({ productSlug }: { productSlug: string }) {
  const [items, setItems] = useState<SimilarProductItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(`/api/ai/similar?product=${encodeURIComponent(productSlug)}&limit=4`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.similar) {
          setItems(data.similar);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productSlug]);

  if (loading || items.length === 0) return null;

  return (
    <section className="mt-10 rounded-2xl border border-[#E2E5EB] bg-[#F5F7FA] p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#C9A227]" />
          <h2 className="font-heading text-lg font-bold text-[#111111]">
            AI Similar Product Discovery
          </h2>
        </div>
        <span className="text-[11px] text-[#6B7280]">
          Compared by category, traits, style &amp; price proximity
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.productId}
            className="flex flex-col justify-between rounded-xl border border-[#E2E5EB] bg-white p-4 text-xs"
          >
            <div>
              <div className="flex items-center justify-between gap-1 text-[10px] text-[#6B7280]">
                <span>{item.brandName}</span>
                {item.isSponsored && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold uppercase text-amber-900">
                    SPONSORED
                  </span>
                )}
              </div>
              <Link
                href={item.productPath}
                className="mt-1.5 block font-heading text-sm font-bold text-[#111111] hover:text-[#315CF5]"
              >
                {item.title}
              </Link>
              <p className="mt-1 text-[11px] text-[#6B7280]">
                {item.sharedTraits.slice(0, 2).join(" · ") || item.category}
              </p>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#ECEEF2] pt-3">
              <span className="font-bold text-[#0F172A]">
                {formatUsd(item.price)} {item.currency}
              </span>
              <a
                href={item.officialStoreUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#315CF5] hover:underline"
              >
                Store <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
