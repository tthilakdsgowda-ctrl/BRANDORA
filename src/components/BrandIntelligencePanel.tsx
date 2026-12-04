"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Globe2,
  Layers,
  Loader2,
  Scale,
  Search,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

interface BrandIntelligencePanelProps {
  brandId: string;
  brandName: string;
}

export function BrandIntelligencePanel({
  brandId,
  brandName,
}: BrandIntelligencePanelProps) {
  const [subTab, setSubTab] = useState<
    "overview" | "products" | "trends" | "competitors" | "compare" | "exports"
  >("overview");
  const [range, setRange] = useState("30d");
  const [granularity, setGranularity] = useState<"daily" | "weekly" | "monthly">("daily");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [overviewData, setOverviewData] = useState<Record<string, unknown> | null>(null);
  const [productsData, setProductsData] = useState<Record<string, unknown> | null>(null);
  const [prodCountryFilter, setProdCountryFilter] = useState("");
  const [trendsData, setTrendsData] = useState<Record<string, unknown> | null>(null);

  // Competitor Discovery filters
  const [compQuery, setCompQuery] = useState("");
  const [compCategory, setCompCategory] = useState("");
  const [compCountry, setCompCountry] = useState("");
  const [competitors, setCompetitors] = useState<Record<string, unknown>[]>([]);
  const [selectedCompId, setSelectedCompId] = useState("");
  const [compareData, setCompareData] = useState<Record<string, unknown> | null>(null);

  // Report exports
  const [exportsList, setExportsList] = useState<Record<string, unknown>[]>([]);
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  const dateQs = useCallback(() => {
    const qs = new URLSearchParams({ brandId, range, granularity });
    if (fromDate) qs.set("from", fromDate);
    if (toDate) qs.set("to", toDate);
    return qs.toString();
  }, [brandId, range, granularity, fromDate, toDate]);

  const loadTab = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (subTab === "overview") {
        const res = await fetch(`/api/brand/analytics?${dateQs()}`);
        const json = await res.json();
        if (!res.ok) setError(json.error ?? "Failed to load brand intelligence.");
        else setOverviewData(json);
      } else if (subTab === "products") {
        const qs = new URLSearchParams({ brandId, range });
        if (fromDate) qs.set("from", fromDate);
        if (toDate) qs.set("to", toDate);
        if (prodCountryFilter) qs.set("country", prodCountryFilter);
        const res = await fetch(`/api/intelligence/products?${qs.toString()}`);
        const json = await res.json();
        if (!res.ok) setError(json.error ?? "Failed to load product intelligence.");
        else setProductsData(json);
      } else if (subTab === "trends") {
        const res = await fetch(`/api/intelligence/trends?range=${range}`);
        const json = await res.json();
        if (!res.ok) setError(json.error ?? "Failed to load category & search trends.");
        else setTrendsData(json);
      } else if (subTab === "competitors") {
        const qs = new URLSearchParams();
        if (compQuery) qs.set("q", compQuery);
        if (compCategory) qs.set("category", compCategory);
        if (compCountry) qs.set("country", compCountry);
        const res = await fetch(`/api/intelligence/competitors?${qs.toString()}`);
        const json = await res.json();
        if (!res.ok) setError(json.error ?? "Failed to discover competitors.");
        else setCompetitors(json.competitors ?? []);
      } else if (subTab === "compare") {
        const qs = new URLSearchParams({ brandId });
        if (selectedCompId) qs.set("competitorId", selectedCompId);
        const res = await fetch(`/api/intelligence/compare?${qs.toString()}`);
        const json = await res.json();
        if (!res.ok) setError(json.error ?? "Failed to load brand comparison.");
        else setCompareData(json);
      } else if (subTab === "exports") {
        const res = await fetch(`/api/intelligence/exports?list=true&brandId=${encodeURIComponent(brandId)}`);
        const json = await res.json();
        if (!res.ok) setError(json.error ?? "Failed to load exports history.");
        else setExportsList(json.exports ?? []);
      }
    } catch {
      setError("Network error communicating with intelligence service.");
    } finally {
      setLoading(false);
    }
  }, [subTab, dateQs, brandId, range, fromDate, toDate, prodCountryFilter, compQuery, compCategory, compCountry, selectedCompId]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  const generateReportExport = async (format: "csv" | "pdf") => {
    setExportMsg(null);
    const res = await fetch("/api/intelligence/exports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        brandId,
        format,
        range,
        from: fromDate || null,
        to: toDate || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setExportMsg(json.error ?? "Could not generate report export.");
      return;
    }
    setExportMsg(`Report generated (${format.toUpperCase()}) with 24h expiring link.`);
    await loadTab();
    if (json.downloadUrl) {
      window.open(json.downloadUrl, "_blank", "noopener,noreferrer");
    }
  };

  const metrics = (overviewData?.metrics as Record<string, number> | undefined) ?? {};
  const trendSeries = (overviewData?.dailySeries as { date: string; views: number; clicks: number }[] | undefined) ?? [];
  const topProducts = (overviewData?.topProducts as Record<string, unknown>[] | undefined) ?? [];
  const countryDistribution = (overviewData?.countryDistribution as Record<string, unknown>[] | undefined) ?? [];
  const categoryDistribution = (overviewData?.categoryDistribution as Record<string, unknown>[] | undefined) ?? [];
  const metricDefs = (overviewData?.metricDefinitions as { key: string; label: string; formula: string; denominator: string }[] | undefined) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5EB] bg-white p-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#315CF5]">
            BRANDORA Business Intelligence
          </p>
          <h2 className="font-heading text-lg font-bold text-[#111111]">
            {brandName} — Global Intelligence &amp; Competitor Benchmarking
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-8 rounded-lg border border-[#E2E5EB] px-2" />
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-8 rounded-lg border border-[#E2E5EB] px-2" />
          {(["7d", "30d", "90d", "12m"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setFromDate("");
                setToDate("");
                setRange(r);
              }}
              className={`rounded-lg px-2.5 py-1.5 font-medium ${
                range === r && !fromDate ? "bg-[#111111] text-white" : "border border-[#E2E5EB] bg-white text-[#6B7280]"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* BI Navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["overview", "Overview & Countries", BarChart3],
            ["products", "Product Analytics", Layers],
            ["trends", "Categories & Search", TrendingUp],
            ["competitors", "Competitor Discovery", Search],
            ["compare", "Compare & Benchmark", Scale],
            ["exports", "CSV & PDF Exports", Download],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
              subTab === id
                ? "bg-[#315CF5] text-white"
                : "border border-[#E2E5EB] bg-white text-[#4B5563] hover:border-[#111111]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center rounded-2xl border border-[#E2E5EB] bg-white p-10 text-xs text-[#6B7280]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#315CF5]" />
          Loading intelligence report...
        </div>
      )}

      {/* 1. OVERVIEW, TRENDS, COUNTRIES & CATEGORIES */}
      {!loading && subTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              ["Profile Views", metrics.brandProfileViews ?? 0, `Unique sessions: ${metrics.uniqueSessions ?? 0}`],
              ["Product Detail Views", metrics.productViews ?? 0, `${topProducts.length} active tracked products`],
              ["Outbound Website Clicks", metrics.officialWebsiteClicks ?? 0, `CTR: ${(metrics.ctrPercent ?? 0).toFixed(2)}%`],
              ["Follows & Saves", `${metrics.brandFollows ?? 0} / ${metrics.productSaves ?? 0}`, "Brand follows / Product saves"],
            ].map(([label, val, sub]) => (
              <div key={String(label)} className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
                <p className="text-xs text-[#6B7280]">{label}</p>
                <p className="mt-1 font-heading text-2xl font-bold text-[#111111]">{val}</p>
                <p className="mt-0.5 text-[11px] text-[#6B7280]">{sub}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-sm font-bold text-[#111111]">Engagement Trend</h3>
                <div className="flex gap-1 text-[11px]">
                  {(["daily", "weekly", "monthly"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGranularity(g)}
                      className={`rounded px-2 py-0.5 capitalize ${
                        granularity === g ? "bg-[#111111] text-white" : "bg-[#F5F6F8] text-[#6B7280]"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
              {trendSeries.length === 0 ? (
                <p className="py-6 text-xs text-[#6B7280]">No trend events recorded in this date window yet.</p>
              ) : (
                <div className="space-y-2">
                  {trendSeries.slice(-14).map((row) => (
                    <div key={row.date} className="flex items-center gap-3 text-xs">
                      <span className="w-24 font-mono text-[#6B7280]">{row.date}</span>
                      <div className="h-2.5 flex-1 rounded-full bg-[#F5F6F8]">
                        <div className="h-2.5 rounded-full bg-[#315CF5]" style={{ width: `${Math.min(100, row.views * 10)}%` }} />
                      </div>
                      <span className="w-28 text-right font-medium">{row.views} v · {row.clicks} c</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Globe2 className="h-4 w-4 text-[#315CF5]" />
                <h3 className="font-heading text-sm font-bold text-[#111111]">Country Distribution (Aggregated Non-PII)</h3>
              </div>
              {countryDistribution.length === 0 ? (
                <p className="py-6 text-xs text-[#6B7280]">Country attribution aggregates appear as traffic is recorded.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {countryDistribution.slice(0, 8).map((c) => (
                    <div key={String(c.country)} className="flex items-center justify-between border-b border-[#F3F4F6] pb-1.5">
                      <span className="font-semibold text-[#111111]">{String(c.country)}</span>
                      <span className="text-[#6B7280]">
                        {String(c.profileViews)} profile · {String(c.productViews)} product · {String(c.outboundClicks)} clicks
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-2">
              <h3 className="font-heading text-sm font-bold text-[#111111]">Category Distribution</h3>
              {categoryDistribution.length === 0 ? (
                <p className="text-xs text-[#6B7280]">No category mappings yet.</p>
              ) : (
                categoryDistribution.map((cat) => (
                  <div key={String(cat.category)} className="flex justify-between border-b border-[#F3F4F6] py-1.5 text-xs">
                    <span className="font-semibold">{String(cat.category)} ({String(cat.productCount)} products)</span>
                    <span className="text-[#6B7280]">{String(cat.views)} views · {String(cat.clicks)} clicks</span>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-2">
              <h3 className="font-heading text-sm font-bold text-[#111111]">Metric Definitions &amp; Accuracy</h3>
              {metricDefs.map((m) => (
                <div key={m.key} className="rounded-lg bg-[#F5F6F8] p-2.5 text-xs">
                  <div className="font-semibold text-[#111111]">{m.label}</div>
                  <div className="text-[#4B5563]">{m.formula}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. PRODUCT PERFORMANCE ANALYTICS */}
      {!loading && subTab === "products" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5EB] bg-white p-4 text-xs">
            <span className="font-semibold text-[#111111]">Filter Product Performance by Country</span>
            <select value={prodCountryFilter} onChange={(e) => setProdCountryFilter(e.target.value)} className="h-8 rounded-lg border border-[#E2E5EB] bg-white px-2.5">
              <option value="">All Countries</option>
              <option value="US">United States</option>
              <option value="IN">India</option>
              <option value="UK">United Kingdom</option>
              <option value="DE">Germany</option>
              <option value="JP">Japan</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Views</th>
                  <th className="px-4 py-3">Sessions</th>
                  <th className="px-4 py-3">Outbound Clicks</th>
                  <th className="px-4 py-3">Saves</th>
                  <th className="px-4 py-3">Engagement Rate</th>
                </tr>
              </thead>
              <tbody>
                {((productsData?.products as Record<string, unknown>[] | undefined) ?? []).map((p) => (
                  <tr key={String(p.id)} className="border-b border-[#ECEEF2] last:border-none">
                    <td className="px-4 py-3 font-semibold">{String(p.title)}</td>
                    <td className="px-4 py-3 text-[#6B7280]">{String(p.category)}</td>
                    <td className="px-4 py-3">{String(p.views)}</td>
                    <td className="px-4 py-3">{String(p.uniqueSessions)}</td>
                    <td className="px-4 py-3">{String(p.outboundClicks)}</td>
                    <td className="px-4 py-3">{String(p.saves)}</td>
                    <td className="px-4 py-3 font-semibold text-[#315CF5]">{Number(p.engagementRatePercent ?? 0).toFixed(2)}%</td>
                  </tr>
                ))}
                {((productsData?.products as unknown[] | undefined) ?? []).length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-[#6B7280]">No product analytics recorded for this filter yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. CATEGORY & SEARCH TREND INTELLIGENCE */}
      {!loading && subTab === "trends" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <strong>Platform Scope Disclosure:</strong>{" "}
            {String(trendsData?.disclaimer ?? "Trends reflect BRANDORA activity only and do not represent total global market demand.")}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-3">
              <h3 className="font-heading text-sm font-bold text-[#111111]">Popular BRANDORA Categories</h3>
              {((trendsData?.popularCategories as Record<string, unknown>[] | undefined) ?? []).map((c) => (
                <div key={String(c.id)} className="flex justify-between border-b border-[#F3F4F6] py-1.5 text-xs">
                  <span className="font-semibold">{String(c.name)}</span>
                  <span className="text-[#6B7280]">{String(c.views)} views · {String(c.searches)} searches · {String(c.engagementCount)} engagements</span>
                </div>
              ))}
              {((trendsData?.popularCategories as unknown[] | undefined) ?? []).length === 0 && (
                <p className="text-xs text-[#6B7280]">No category trend events collected yet.</p>
              )}
            </div>

            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-3">
              <h3 className="font-heading text-sm font-bold text-[#111111]">
                Search Trends (Privacy Threshold ≥ {String(trendsData?.minSearchAggregationThreshold ?? 3)} searches)
              </h3>
              {((trendsData?.searchTrends as Record<string, unknown>[] | undefined) ?? []).map((t) => (
                <div key={String(t.term)} className="flex justify-between border-b border-[#F3F4F6] py-1.5 text-xs">
                  <span className="font-semibold">{String(t.term)}</span>
                  <span className="text-[#6B7280]">
                    {String(t.searchCount)} searches · ~{String(t.avgResultCount)} results · {Number(t.engagementRatePercent ?? 0).toFixed(1)}% engagement
                  </span>
                </div>
              ))}
              {((trendsData?.searchTrends as unknown[] | undefined) ?? []).length === 0 && (
                <p className="text-xs text-[#6B7280]">No search queries meet minimum privacy aggregation threshold yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. COMPETITOR DISCOVERY */}
      {!loading && subTab === "competitors" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E2E5EB] bg-white p-4 text-xs sm:grid-cols-4">
            <input value={compQuery} onChange={(e) => setCompQuery(e.target.value)} placeholder="Search brand name or description..." className="h-9 rounded-lg border border-[#E2E5EB] px-3" />
            <input value={compCategory} onChange={(e) => setCompCategory(e.target.value)} placeholder="Category (e.g. Fashion)" className="h-9 rounded-lg border border-[#E2E5EB] px-3" />
            <input value={compCountry} onChange={(e) => setCompCountry(e.target.value)} placeholder="Country (e.g. Japan, India)" className="h-9 rounded-lg border border-[#E2E5EB] px-3" />
            <Button size="sm" variant="primary" onClick={() => void loadTab()}>Filter Competitors</Button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {competitors.map((comp) => (
              <div key={String(comp.id)} className="flex flex-col justify-between rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-3 text-xs">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-heading text-base font-bold text-[#111111]">{String(comp.brandName)}</span>
                    <span className="rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[10px] font-semibold text-[#315CF5]">
                      Completeness: {String(comp.completenessScore)}/100
                    </span>
                  </div>
                  <p className="mt-1 text-[#6B7280]">{String(comp.category)} · {String(comp.country)} · {String(comp.productCount)} public products</p>
                  <p className="mt-2 line-clamp-2 text-[#4B5563]">{String(comp.publicDescription)}</p>
                  <p className="mt-2 text-[11px] text-[#6B7280]">
                    Source: {String(comp.sourceName)} · Verified: {String(comp.lastVerifiedAt).slice(0, 10)}
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-[#ECEEF2] pt-3">
                  <a href={String(comp.websiteUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#315CF5] hover:underline">
                    Official Site <ExternalLink className="h-3 w-3" />
                  </a>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedCompId(String(comp.id));
                      setSubTab("compare");
                    }}
                  >
                    Compare Brand →
                  </Button>
                </div>
              </div>
            ))}
            {competitors.length === 0 && (
              <p className="col-span-2 rounded-2xl border border-[#E2E5EB] bg-white p-8 text-center text-xs text-[#6B7280]">No matching public competitors found.</p>
            )}
          </div>
        </div>
      )}

      {/* 5. BRAND COMPARISON & COHORT BENCHMARKING */}
      {!loading && subTab === "compare" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {Boolean(compareData?.ownBrand) && (
              <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-2 text-xs">
                <span className="rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[10px] font-semibold text-[#315CF5]">YOUR BRAND</span>
                <h3 className="font-heading text-lg font-bold">{String((compareData?.ownBrand as Record<string, unknown>).name)}</h3>
                <p>Profile Completeness: <strong>{String((compareData?.ownBrand as Record<string, unknown>).completenessScore)}/100</strong></p>
                <p>Published Products: <strong>{String((compareData?.ownBrand as Record<string, unknown>).productCount)}</strong></p>
                <p>Public Social Links: <strong>{String((compareData?.ownBrand as Record<string, unknown>).socialLinksCount)}</strong></p>
                <p>Categories: {((compareData?.ownBrand as { categoryCoverage?: string[] }).categoryCoverage ?? []).join(", ") || "General"}</p>
              </div>
            )}

            {compareData?.competitor ? (
              <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-2 text-xs">
                <span className="rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[10px] font-semibold text-[#374151]">PUBLIC COMPETITOR PROFILE</span>
                <h3 className="font-heading text-lg font-bold">{String((compareData.competitor as Record<string, unknown>).name)}</h3>
                <p>Profile Completeness: <strong>{String((compareData.competitor as Record<string, unknown>).completenessScore)}/100</strong></p>
                <p>Published Products: <strong>{String((compareData.competitor as Record<string, unknown>).productCount)}</strong></p>
                <p>Public Social Links: <strong>{String((compareData.competitor as Record<string, unknown>).socialLinksCount)}</strong></p>
                <p>Categories: {((compareData.competitor as { categoryCoverage?: string[] }).categoryCoverage ?? []).join(", ") || "General"}</p>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] p-6 text-xs text-[#6B7280]">
                Select any public brand from <strong>Competitor Discovery</strong> to view side-by-side public completeness, product coverage, and social links.
              </div>
            )}
          </div>

          {/* Anonymized Benchmarking Cohort */}
          <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-3 text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#315CF5]" />
              <h3 className="font-heading text-base font-bold text-[#111111]">Anonymized Industry Benchmark Cohort</h3>
            </div>
            <p className="text-[#6B7280]">
              {String((compareData?.benchmarking as Record<string, unknown> | undefined)?.methodology ?? "")}
            </p>
            {(compareData?.benchmarking as { gatedByPlan?: boolean } | undefined)?.gatedByPlan ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                Cohort Benchmarking is available on Pro, Professional, Business, or Enterprise analytics tiers.
              </div>
            ) : (compareData?.benchmarking as { meetsThreshold?: boolean } | undefined)?.meetsThreshold ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {(() => {
                  const bm = (compareData?.benchmarking as { benchmarks: Record<string, number>; cohortSize: number });
                  return [
                    ["Cohort Size", `${bm.cohortSize} brands`],
                    ["Avg Profile Views (30d)", bm.benchmarks.avgProfileViews],
                    ["Avg Outbound Clicks", bm.benchmarks.avgOutboundClicks],
                    ["Cohort CTR (%)", `${bm.benchmarks.cohortCtrPercent}%`],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="rounded-xl bg-[#F5F6F8] p-3">
                      <div className="text-[#6B7280]">{k}</div>
                      <div className="mt-1 font-heading text-lg font-bold">{v}</div>
                    </div>
                  ));
                })()}
              </div>
            ) : (
              <div className="rounded-xl bg-[#F5F6F8] p-3 text-[#6B7280]">
                Cohort privacy threshold not met yet (requires ≥ {String((compareData?.benchmarking as { minCohortThreshold?: number })?.minCohortThreshold ?? 5)} active brands in cohort before publishing anonymized averages).
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. CSV & PDF REPORT EXPORTS */}
      {!loading && subTab === "exports" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5EB] bg-white p-5">
            <div>
              <h3 className="font-heading text-base font-bold text-[#111111]">Downloadable Business Reports</h3>
              <p className="text-xs text-[#6B7280]">Includes brand name, date range, explicit metric definitions, summary metrics &amp; 24-hour secure tokens.</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => void generateReportExport("csv")}>
                <FileSpreadsheet className="mr-1.5 h-4 w-4" />
                Generate CSV Report
              </Button>
              <Button size="sm" variant="primary" onClick={() => void generateReportExport("pdf")}>
                <FileText className="mr-1.5 h-4 w-4" />
                Generate PDF Report
              </Button>
            </div>
          </div>

          {exportMsg && (
            <div className="rounded-xl border border-[#C9A45C]/45 bg-[#FAF6EE] px-4 py-2.5 text-xs text-[#6B532B]">
              {exportMsg}
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Generated</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3">Download</th>
                </tr>
              </thead>
              <tbody>
                {exportsList.map((ex) => (
                  <tr key={String(ex.id)} className="border-b border-[#ECEEF2] last:border-none">
                    <td className="px-4 py-3 font-semibold uppercase">{String(ex.format)}</td>
                    <td className="px-4 py-3">{String(ex.date_range_label)}</td>
                    <td className="px-4 py-3 text-[#6B7280]">{new Date(String(ex.created_at)).toLocaleString()}</td>
                    <td className="px-4 py-3 text-[#6B7280]">{new Date(String(ex.expires_at)).toLocaleString()}</td>
                    <td className="px-4 py-3">
                      <a href={String(ex.file_path)} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#315CF5] underline">
                        Download Link
                      </a>
                    </td>
                  </tr>
                ))}
                {exportsList.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-[#6B7280]">No report exports created yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
