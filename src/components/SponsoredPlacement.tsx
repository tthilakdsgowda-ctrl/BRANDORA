import React from "react";
import type { Brand } from "@/types/brandora";
import { BrandCard } from "@/components/BrandCard";
import { SponsoredBadge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";

/**
 * Isolated Paid Placement Container.
 * Enforces visible SPONSORED disclosure and keeps paid placements completely
 * separate from organic discovery and search result rankings.
 */
export function SponsoredPlacement({
  brands,
  title = "Sponsored Brands",
  subtitle = "Paid partner placements are always clearly labeled SPONSORED and never influence organic search rankings.",
  layout = "grid",
}: {
  brands: Brand[];
  title?: string;
  subtitle?: string;
  layout?: "grid" | "banner";
}) {
  if (brands.length === 0) return null;

  if (layout === "banner") {
    const lead = brands[0];
    return (
      <aside
        aria-label="Sponsored brand placement"
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#C9A45C]/45 bg-[#FAF6EE] p-5"
      >
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <SponsoredBadge />
            <span className="text-xs font-semibold text-[#9E7935]">
              Paid Partner Placement · Separate from Organic Results
            </span>
          </div>
          <p className="text-sm text-[#111111]">
            <strong className="font-heading text-base">{lead.name}</strong> —{" "}
            <span className="text-[#6B7280]">{lead.tagline}</span>
          </p>
        </div>
        <LinkButton href={`/brands/${lead.slug}`} variant="outline" size="sm">
          Explore Partner
        </LinkButton>
      </aside>
    );
  }

  return (
    <section aria-label={title} className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-1.5 flex items-center gap-2">
            <SponsoredBadge />
            <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#C9A45C]">
              Paid Partner Placements
            </span>
          </div>
          <h2 className="font-heading text-2xl sm:text-[28px] font-bold tracking-tight text-[#111111]">
            {title}
          </h2>
          <p className="mt-1 text-sm text-[#6B7280]">{subtitle}</p>
        </div>
        <LinkButton href="/advertise" variant="ghost" size="sm">
          How Ads Work →
        </LinkButton>
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {brands.map((brand) => (
          <BrandCard key={brand.id} brand={brand} showSponsoredBadge />
        ))}
      </div>
    </section>
  );
}
