import type { Metadata } from "next";
import Link from "next/link";
import { TrendingUp, Globe2, Search, Info } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildSeoMetadata } from "@/lib/seo/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildSeoMetadata({
  title: "Internal Platform AI Trend Analytics | BRANDORA",
  description:
    "Explore popular BRANDORA search queries, trending categories, most-viewed brands, and country engagement based strictly on internal platform telemetry.",
  canonicalPath: "/trends",
});

export default async function AiTrendsPage() {
  const supabase = await createSupabaseServerClient();
  let popularSearches: Array<{ query: string; count: number }> = [];
  let topBrands: Array<{ name: string; country: string; slug: string; is_verified: boolean }> = [];

  if (supabase) {
    const [{ data: events }, { data: brands }] = await Promise.all([
      supabase
        .from("discovery_events")
        .select("search_query")
        .eq("event_type", "search_query")
        .not("search_query", "is", null)
        .limit(2000),
      supabase
        .from("brands")
        .select("name, country, slug, is_verified")
        .eq("approval_status", "approved")
        .eq("is_trending", true)
        .limit(8),
    ]);

    const counts = new Map<string, number>();
    for (const ev of events ?? []) {
      const q = ev.search_query?.trim().toLowerCase();
      if (q) counts.set(q, (counts.get(q) ?? 0) + 1);
    }
    popularSearches = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([query, count]) => ({ query, count }));
    topBrands = brands ?? [];
  }

  return (
    <div className="bg-[#FFFFFF]">
      <section className="border-b border-[#E5E7EB] bg-[#F5F7FA] py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-xs font-medium text-[#0F172A]">
            <TrendingUp className="h-3.5 w-3.5 text-[#C9A227]" />
            Internal Platform Intelligence
          </span>
          <h1 className="mt-4 font-heading text-3xl font-bold text-[#0F172A] sm:text-4xl">
            BRANDORA Search &amp; Discovery Trends
          </h1>
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>Methodology Notice:</strong> Metrics displayed here reflect{" "}
              <em>internal BRANDORA platform searches and views only</em> — not external retail
              or third-party market research.
            </span>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl grid grid-cols-1 gap-8 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:px-8">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
          <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-[#0F172A]">
            <Search className="h-4 w-4 text-[#315CF5]" />
            Popular Platform Searches
          </h2>
          <div className="mt-4 space-y-2 text-xs">
            {popularSearches.length === 0 ? (
              <p className="text-[#6B7280]">
                No internal platform search volume recorded yet. Explore via{" "}
                <Link href="/search" className="text-[#315CF5] underline">Search</Link>.
              </p>
            ) : (
              popularSearches.map((s) => (
                <div key={s.query} className="flex items-center justify-between rounded-lg border border-[#E5E7EB] px-3 py-2">
                  <Link href={`/search?q=${encodeURIComponent(s.query)}`} className="font-semibold hover:text-[#315CF5]">
                    {s.query}
                  </Link>
                  <span className="text-[#6B7280]">{s.count} searches</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
          <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-[#0F172A]">
            <Globe2 className="h-4 w-4 text-[#C9A227]" />
            Trending Approved Brands
          </h2>
          <div className="mt-4 space-y-2 text-xs">
            {topBrands.length === 0 ? (
              <p className="text-[#6B7280]">
                No database trending brands flagged yet. Browse{" "}
                <Link href="/trending" className="text-[#315CF5] underline">Curated Trending</Link>.
              </p>
            ) : (
              topBrands.map((b) => (
                <Link
                  key={b.slug}
                  href={`/brands/${b.slug}`}
                  className="flex items-center justify-between rounded-lg border border-[#E5E7EB] px-3 py-2 hover:border-[#315CF5]"
                >
                  <span className="font-semibold text-[#0F172A]">{b.name}</span>
                  <span className="text-[#6B7280]">{b.country}</span>
                </Link>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
