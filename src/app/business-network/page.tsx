"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Factory,
  Filter,
  Globe2,
  Handshake,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { B2B_CATEGORIES, B2B_INDUSTRIES } from "@/lib/b2b/network";
import { SponsoredBadge } from "@/components/ui/Badge";
import { SponsoredAdSlot } from "@/components/SponsoredAdSlot";

interface BusinessCardItem {
  id: string;
  slug: string;
  company_name?: string;
  companyName?: string;
  country: string;
  industry: string;
  category_slug?: string;
  categorySlug?: string;
  business_type?: string;
  businessType?: string;
  description: string;
  min_order_quantity?: number;
  minOrderQuantity?: number;
  moq_unit?: string;
  moqUnit?: string;
  verification_status?: string;
  verificationStatus?: string;
  listing_tier?: string;
  listingTier?: string;
  is_sponsored?: boolean;
  isSponsored?: boolean;
  sampleLabel?: string;
}

export default function BusinessNetworkDirectoryPage() {
  const [businesses, setBusinesses] = useState<BusinessCardItem[]>([]);
  const [source, setSource] = useState("loading");
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [country, setCountry] = useState("");
  const [industry, setIndustry] = useState("");
  const [productType, setProductType] = useState("");
  const [businessType, setBusinessType] = useState("");
  const [maxMoq, setMaxMoq] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "9" });
      if (q.trim()) params.set("q", q.trim());
      if (category) params.set("category", category);
      if (country.trim()) params.set("country", country.trim());
      if (industry) params.set("industry", industry);
      if (productType.trim()) params.set("productType", productType.trim());
      if (businessType.trim()) params.set("businessType", businessType.trim());
      if (maxMoq.trim()) params.set("maxMoq", maxMoq.trim());
      if (verifiedOnly) params.set("verifiedOnly", "true");

      const res = await fetch(`/api/b2b/businesses?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setBusinesses(data.businesses ?? []);
        setTotalPages(data.totalPages ?? 1);
        setSource(data.source ?? "database");
      }
    } finally {
      setLoading(false);
    }
  }, [page, q, category, country, industry, productType, businessType, maxMoq, verifiedOnly]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  return (
    <div className="bg-[#FFFFFF]">
      {/* Hero */}
      <section className="border-b border-[#E5E7EB] bg-[#0F172A] text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-[#C9A227]">
                <Factory className="h-3.5 w-3.5" />
                BRANDORA Business Network (B2B)
              </span>
              <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight sm:text-5xl">
                Global B2B Suppliers, Manufacturers &amp; Distribution Partners
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#CBD5E1] sm:text-base">
                Connect directly with manufacturers, private-label mills, packaging studios,
                wholesalers, and logistics providers. Submit structured wholesale enquiries and
                negotiate securely inside BRANDORA.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/dashboard/business"
                className="rounded-xl bg-[#C9A227] px-5 py-3 text-xs font-semibold text-[#0F172A] hover:opacity-95"
              >
                Register Business / B2B Console
              </Link>
              <Link
                href="/business-network/opportunities"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 px-5 py-3 text-xs font-semibold text-white hover:bg-white/10"
              >
                <Handshake className="h-4 w-4 text-[#C9A227]" />
                Partnership Opportunities
              </Link>
            </div>
          </div>

          {/* 10 Business Category Quick Chips */}
          <div className="mt-8 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setCategory("");
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                category === ""
                  ? "bg-[#C9A227] text-[#0F172A]"
                  : "border border-white/15 bg-white/5 text-white hover:bg-white/10"
              }`}
            >
              All 10 B2B Categories
            </button>
            {B2B_CATEGORIES.map((cat) => (
              <button
                key={cat.slug}
                type="button"
                onClick={() => {
                  setCategory(cat.slug);
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  category === cat.slug
                    ? "bg-[#C9A227] text-[#0F172A]"
                    : "border border-white/15 bg-white/5 text-white hover:bg-white/10"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Advanced Filter Bar */}
      <section className="border-b border-[#E5E7EB] bg-[#F5F7FA] py-6">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
            <Filter className="h-3.5 w-3.5 text-[#315CF5]" />
            <span>Advanced Supplier &amp; Capability Filters</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7280]" />
              <input
                type="text"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Search company, capabilities, materials..."
                className="w-full rounded-lg border border-[#E5E7EB] bg-white py-2 pl-9 pr-3"
              />
            </div>
            <input
              type="text"
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                setPage(1);
              }}
              placeholder="Country (e.g. India, Japan, Germany)"
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2"
            />
            <select
              value={industry}
              onChange={(e) => {
                setIndustry(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2"
            >
              <option value="">All Industries</option>
              {B2B_INDUSTRIES.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={productType}
              onChange={(e) => {
                setProductType(e.target.value);
                setPage(1);
              }}
              placeholder="Product Type (e.g. Apparel, Packaging)"
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2"
            />
            <input
              type="text"
              value={businessType}
              onChange={(e) => {
                setBusinessType(e.target.value);
                setPage(1);
              }}
              placeholder="Business Type (e.g. OEM, 3PL, Export)"
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2"
            />
            <input
              type="number"
              min={1}
              value={maxMoq}
              onChange={(e) => {
                setMaxMoq(e.target.value);
                setPage(1);
              }}
              placeholder="Max MOQ (units)"
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2"
            />
            <label className="flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 font-medium text-[#0F172A]">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => {
                  setVerifiedOnly(e.target.checked);
                  setPage(1);
                }}
              />
              Verified Businesses Only
            </label>
            <button
              type="button"
              onClick={() => {
                setQ("");
                setCategory("");
                setCountry("");
                setIndustry("");
                setProductType("");
                setBusinessType("");
                setMaxMoq("");
                setVerifiedOnly(false);
                setPage(1);
              }}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 font-semibold text-[#0F172A] hover:border-[#0F172A]"
            >
              Reset Filters
            </button>
          </div>
        </div>
      </section>

      {/* Results Grid */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <SponsoredAdSlot placement="business_network" country={country || undefined} className="mb-6" />
        {source === "sample_directory" && (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <strong>Illustrative B2B Directory Preview:</strong> Showing sample profiles until
            approved B2B companies are registered in PostgreSQL. Sample listings carry unverified
            status and do not represent live supplier credentials.
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-56 animate-pulse rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA]" />
            ))}
          </div>
        ) : businesses.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center text-sm text-[#6B7280]">
            No businesses matched those filters. Try raising Max MOQ or clearing your search query.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {businesses.map((biz) => {
              const name = biz.company_name || biz.companyName || "Business";
              const catSlug = biz.category_slug || biz.categorySlug || "suppliers";
              const moq = biz.min_order_quantity ?? biz.minOrderQuantity ?? 50;
              const unit = biz.moq_unit || biz.moqUnit || "units";
              const ver = biz.verification_status || biz.verificationStatus || "unverified";
              const sponsored = Boolean(biz.is_sponsored ?? biz.isSponsored);
              const tier = biz.listing_tier || biz.listingTier || "free";

              return (
                <article
                  key={biz.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-6 transition hover:border-[#0F172A] hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F172A] font-heading text-sm font-bold text-[#C9A227]">
                        {name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {sponsored && <SponsoredBadge />}
                        {tier === "featured" && !sponsored && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[10px] font-semibold text-[#315CF5]">
                            <Sparkles className="h-3 w-3" />
                            Featured
                          </span>
                        )}
                        {ver === "verified" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            <ShieldCheck className="h-3 w-3" />
                            Verified B2B
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#F5F7FA] px-2.5 py-0.5 text-[10px] font-medium text-[#6B7280]">
                            {biz.sampleLabel || ver}
                          </span>
                        )}
                      </div>
                    </div>

                    <h2 className="mt-4 font-heading text-lg font-bold text-[#0F172A]">
                      {name}
                    </h2>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-[#6B7280]">
                      <Globe2 className="h-3.5 w-3.5" />
                      {biz.country} · {biz.industry} ·{" "}
                      <span className="capitalize">{catSlug.replace(/-/g, " ")}</span>
                    </p>
                    <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-[#4B5563]">
                      {biz.description}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-[#E5E7EB] pt-4 text-xs">
                    <span className="font-medium text-[#0F172A]">
                      MOQ: {moq} {unit}
                    </span>
                    <Link
                      href={`/business-network/${biz.slug}`}
                      className="inline-flex items-center gap-1 font-semibold text-[#315CF5] hover:underline"
                    >
                      <Building2 className="h-3.5 w-3.5" />
                      View Profile &amp; Enquire →
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="mt-8 flex items-center justify-between text-xs text-[#6B7280]">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-lg border border-[#E5E7EB] px-3 py-1.5 font-medium disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-[#E5E7EB] px-3 py-1.5 font-medium disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
