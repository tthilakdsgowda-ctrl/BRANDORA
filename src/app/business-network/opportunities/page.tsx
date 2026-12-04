"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Handshake, Globe2, Search } from "lucide-react";
import { B2B_OPPORTUNITY_TYPES } from "@/lib/b2b/network";
import { SponsoredBadge } from "@/components/ui/Badge";

interface OpportunityRow {
  id: string;
  opportunity_type: string;
  title: string;
  description: string;
  target_countries: string[];
  min_order_requirement: string;
  is_sponsored: boolean;
  business?: {
    slug: string;
    company_name: string;
    country: string;
  } | null;
}

export default function BusinessOpportunitiesPage() {
  const [items, setItems] = useState<OpportunityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [opportunityType, setOpportunityType] = useState("");
  const [country, setCountry] = useState("");
  const [q, setQ] = useState("");

  const loadOpps = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (opportunityType) qs.set("opportunityType", opportunityType);
      if (country.trim()) qs.set("country", country.trim());
      if (q.trim()) qs.set("q", q.trim());

      const res = await fetch(`/api/b2b/opportunities?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setItems(data.opportunities ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [opportunityType, country, q]);

  useEffect(() => {
    void loadOpps();
  }, [loadOpps]);

  return (
    <div className="bg-[#FFFFFF]">
      <section className="border-b border-[#E5E7EB] bg-[#F5F7FA] py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-xs font-medium text-[#0F172A]">
                <Handshake className="h-3.5 w-3.5 text-[#C9A227]" />
                B2B Partnership Marketplace
              </span>
              <h1 className="mt-3 font-heading text-3xl font-bold text-[#0F172A]">
                Global B2B Partnership Opportunities
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[#6B7280]">
                Browse distributor mandates, manufacturing contracts, wholesale openings,
                retail buyers, private-label programs, and cross-border expansion briefs.
              </p>
            </div>
            <Link
              href="/dashboard/business"
              className="rounded-xl bg-[#0F172A] px-5 py-2.5 text-xs font-semibold text-white"
            >
              Post Opportunity →
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7280]" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search partnership titles or briefs..."
                className="w-full rounded-lg border border-[#E5E7EB] bg-white py-2 pl-9 pr-3"
              />
            </div>
            <select
              value={opportunityType}
              onChange={(e) => setOpportunityType(e.target.value)}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2"
            >
              <option value="">All Partnership Types</option>
              {B2B_OPPORTUNITY_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="Target Market (e.g. India, UK, US)"
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2"
            />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {loading ? (
          <p className="text-sm text-[#6B7280]">Loading open B2B opportunities...</p>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center text-sm text-[#6B7280]">
            No active partnership opportunities published yet matching your filter.{" "}
            <Link href="/dashboard/business" className="font-semibold text-[#315CF5] underline">
              Publish the first opportunity
            </Link>
            .
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {items.map((op) => (
              <div
                key={op.id}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#315CF5]">
                    {op.opportunity_type.replace("_", " ")}
                  </span>
                  {op.is_sponsored && <SponsoredBadge />}
                </div>
                <h2 className="font-heading text-lg font-bold text-[#0F172A]">
                  {op.title}
                </h2>
                <p className="text-xs leading-relaxed text-[#4B5563]">
                  {op.description}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-xs text-[#6B7280]">
                  <span className="inline-flex items-center gap-1">
                    <Globe2 className="h-3.5 w-3.5" />
                    {(op.target_countries ?? []).join(", ") || "Global"}
                  </span>
                  {op.business && (
                    <Link
                      href={`/business-network/${op.business.slug}`}
                      className="font-semibold text-[#315CF5] hover:underline"
                    >
                      {op.business.company_name} →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
