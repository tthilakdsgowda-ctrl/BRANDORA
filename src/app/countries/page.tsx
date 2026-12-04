import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SponsoredAdSlot } from "@/components/SponsoredAdSlot";
import { buildSeoMetadata, COUNTRY_SEO_TARGETS } from "@/lib/seo/config";
import { getPublicApprovedBrands } from "@/lib/seo/data";

export const metadata: Metadata = buildSeoMetadata({
  title: "Global Brands by Country & Region | BRANDORA",
  description:
    "Discover official consumer brands from India, United States, Japan, United Kingdom, Germany, and worldwide on BRANDORA.",
  canonicalPath: "/countries",
});

export default async function CountriesIndexPage() {
  const brands = await getPublicApprovedBrands();

  return (
    <div className="mx-auto max-w-[1280px] space-y-10 px-5 py-10 sm:px-7">
      <Breadcrumbs
        items={[
          { name: "Home", path: "/" },
          { name: "Countries", path: "/countries" },
        ]}
      />

      <header>
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#315CF5]">
          International Brand Discovery
        </p>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
          Explore Brands by Country
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#6B7280]">
          Country-localized discovery pages with regional currency labels and approved official brand storefronts.
        </p>
      </header>

      <SponsoredAdSlot placement="country" />

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {COUNTRY_SEO_TARGETS.map((c) => {
          const count = brands.filter(
            (b) => b.country.toLowerCase() === c.countryName.toLowerCase()
          ).length;
          return (
            <Link
              key={c.slug}
              href={`/countries/${c.slug}`}
              className="flex flex-col justify-between rounded-2xl border border-[#E2E5EB] bg-white p-6 transition-all hover:border-[#315CF5] hover:shadow-card"
            >
              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#315CF5]">{c.currency} · {c.hreflang}</span>
                  <span className="text-[#6B7280]">{count} brands</span>
                </div>
                <h2 className="font-heading text-xl font-bold text-[#111111]">
                  {c.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#6B7280]">
                  {c.description}
                </p>
              </div>
              <span className="mt-4 text-xs font-semibold text-[#315CF5]">
                Explore {c.title} →
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
