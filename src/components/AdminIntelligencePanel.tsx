"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Globe2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

interface AdminIntelligencePanelProps {
  onNotice: (notice: { type: "success" | "info" | "error"; text: string }) => void;
}

export function AdminIntelligencePanel({ onNotice }: AdminIntelligencePanelProps) {
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState("30d");
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [planDrafts, setPlanDrafts] = useState<Record<string, Record<string, unknown>>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/intelligence?range=${range}`);
      const json = await res.json();
      if (!res.ok) {
        onNotice({ type: "error", text: json.error ?? "Failed to load platform intelligence." });
        return;
      }
      setData(json);
    } catch {
      onNotice({ type: "error", text: "Network error loading platform analytics." });
    } finally {
      setLoading(false);
    }
  }, [range, onNotice]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const mutateIntel = async (payload: Record<string, unknown>, okText: string) => {
    const res = await fetch("/api/admin/intelligence", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      onNotice({ type: "error", text: json.error ?? "Operation failed." });
      return;
    }
    onNotice({ type: "success", text: okText });
    await loadData();
  };

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-[#E2E5EB] bg-white p-12 text-xs text-[#6B7280]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#315CF5]" />
        Loading Platform Brand Intelligence Dashboard...
      </div>
    );
  }

  const kpis = (data?.kpis as Record<string, number> | undefined) ?? {};
  const popularCategories = (data?.popularCategories as Record<string, unknown>[] | undefined) ?? [];
  const activeCountries = (data?.activeCountries as Record<string, unknown>[] | undefined) ?? [];
  const searchTrends = (data?.searchTrends as Record<string, unknown>[] | undefined) ?? [];
  const engagementTrends = (data?.engagementTrends as Record<string, unknown>[] | undefined) ?? [];
  const brandGrowthTrends = (data?.brandGrowthTrends as Record<string, unknown>[] | undefined) ?? [];
  const planConfigs = (data?.planConfigs as Record<string, unknown>[] | undefined) ?? [];
  const sysHealth = (data?.systemHealth as Record<string, unknown> | undefined) ?? {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5EB] bg-white p-5">
        <div>
          <h2 className="font-heading text-lg font-bold text-[#111111]">
            Platform Intelligence, Cohort Benchmarks &amp; Plan Access
          </h2>
          <p className="text-xs text-[#6B7280]">
            Real aggregated engagement across all BRANDORA brands, products, countries, and search queries.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["7d", "30d", "90d", "12m"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                range === r ? "bg-[#111111] text-white" : "border border-[#E2E5EB] bg-white text-[#6B7280]"
              }`}
            >
              {r}
            </button>
          ))}
          <Button size="sm" variant="primary" onClick={() => void mutateIntel({ action: "recompute_cohorts" }, "Anonymized cohort benchmarks refreshed.")}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh Benchmark Cohorts
          </Button>
        </div>
      </div>

      {/* Platform KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        {[
          ["Registered Brands", kpis.totalBrands ?? 0],
          ["Listed Products", kpis.totalProducts ?? 0],
          ["Total Profile Views", kpis.totalProfileViews ?? 0],
          ["Total Product Views", kpis.totalProductViews ?? 0],
          ["Outbound Clicks", kpis.totalOutboundClicks ?? 0],
          ["Dup Events Filtered", kpis.duplicateEventsFiltered ?? 0],
        ].map(([label, val]) => (
          <div key={String(label)} className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
            <p className="text-[11px] font-medium text-[#6B7280]">{label}</p>
            <p className="mt-1 font-heading text-xl font-bold text-[#111111]">{val}</p>
          </div>
        ))}
      </div>

      {/* Categories, Countries, Search & System Health */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-2 text-xs">
          <div className="flex items-center gap-2"><TrendingUp className="h-4 w-4 text-[#315CF5]" /><h3 className="font-heading text-sm font-bold">Popular Categories (Within BRANDORA)</h3></div>
          {popularCategories.map((c) => (
            <div key={String(c.name)} className="flex justify-between border-b border-[#F3F4F6] py-1.5">
              <span className="font-semibold">{String(c.name)}</span>
              <span className="text-[#6B7280]">{String(c.views)} views · {String(c.searches)} searches · {String(c.engagement)} eng</span>
            </div>
          ))}
          {popularCategories.length === 0 && <p className="text-[#6B7280]">No category rollup metrics recorded yet.</p>}
        </div>

        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-2 text-xs">
          <div className="flex items-center gap-2"><Globe2 className="h-4 w-4 text-[#315CF5]" /><h3 className="font-heading text-sm font-bold">Most Active Countries</h3></div>
          {activeCountries.map((ct) => (
            <div key={String(ct.country)} className="flex justify-between border-b border-[#F3F4F6] py-1.5">
              <span className="font-semibold">{String(ct.country)}</span>
              <span className="text-[#6B7280]">{String(ct.views)} views · {String(ct.clicks)} clicks</span>
            </div>
          ))}
          {activeCountries.length === 0 && <p className="text-[#6B7280]">No country metrics recorded yet.</p>}
        </div>

        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-2 text-xs">
          <div className="flex items-center gap-2"><BarChart3 className="h-4 w-4 text-[#315CF5]" /><h3 className="font-heading text-sm font-bold">Platform Search Trends &amp; Engagement</h3></div>
          {searchTrends.slice(0, 8).map((s) => (
            <div key={String(s.normalized_search_term)} className="flex justify-between border-b border-[#F3F4F6] py-1.5">
              <span className="font-semibold">{String(s.normalized_search_term)}</span>
              <span className="text-[#6B7280]">{String(s.search_count)} searches · {String(s.result_count)} results</span>
            </div>
          ))}
          {engagementTrends.length > 0 && (
            <p className="pt-2 text-[11px] text-[#6B7280]">Engagement timeline days recorded: {engagementTrends.length}</p>
          )}
          {searchTrends.length === 0 && <p className="text-[#6B7280]">No aggregated search trends logged yet.</p>}
        </div>

        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-2 text-xs">
          <div className="flex items-center gap-2"><Activity className="h-4 w-4 text-emerald-600" /><h3 className="font-heading text-sm font-bold">Brand Growth &amp; Analytics Health</h3></div>
          <p className="text-[#6B7280]">
            Rollups Ready: <strong>{sysHealth.rollupTablesReady ? "Healthy" : "Pending Migration"}</strong> · Minimum Cohort Privacy Threshold: <strong>{String(sysHealth.minCohortThreshold ?? 5)}</strong>
          </p>
          {brandGrowthTrends.slice(-6).map((g) => (
            <div key={String(g.month)} className="flex justify-between border-b border-[#F3F4F6] py-1.5">
              <span className="font-semibold">{String(g.month)}</span>
              <span className="text-[#6B7280]">+{String(g.newBrands)} brands</span>
            </div>
          ))}
        </div>
      </div>

      {/* Configurable Analytics Tier Capabilities */}
      <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
        <div className="flex items-center gap-2 border-b border-[#E2E5EB] px-4 py-3">
          <ShieldCheck className="h-4 w-4 text-[#315CF5]" />
          <h3 className="font-heading text-sm font-bold">Configurable Analytics Plan Access &amp; Feature Limits</h3>
        </div>
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
              <th className="px-4 py-3">Plan Tier</th>
              <th className="px-4 py-3">History Limit (Days)</th>
              <th className="px-4 py-3">Max Tracked Products</th>
              <th className="px-4 py-3">CSV / PDF Exports</th>
              <th className="px-4 py-3">Cohort Benchmarking</th>
              <th className="px-4 py-3">Save</th>
            </tr>
          </thead>
          <tbody>
            {planConfigs.map((p) => {
              const key = String(p.plan_key);
              const draft = planDrafts[key] ?? {
                historicalDaysLimit: Number(p.historical_days_limit ?? 30),
                maxTrackedProducts: Number(p.max_tracked_products ?? 10),
                exportEnabled: Boolean(p.export_enabled),
                benchmarkingEnabled: Boolean(p.benchmarking_enabled),
              };
              const setField = (f: string, val: unknown) =>
                setPlanDrafts((prev) => ({ ...prev, [key]: { ...draft, [f]: val } }));

              return (
                <tr key={key} className="border-b border-[#ECEEF2] last:border-none">
                  <td className="px-4 py-2.5 font-semibold uppercase">{String(p.display_name)} ({key})</td>
                  <td className="px-4 py-2.5">
                    <input type="number" min={7} value={Number(draft.historicalDaysLimit)} onChange={(e) => setField("historicalDaysLimit", Number(e.target.value))} className="h-8 w-20 rounded border border-[#E2E5EB] px-2" />
                  </td>
                  <td className="px-4 py-2.5">
                    <input type="number" min={1} value={Number(draft.maxTrackedProducts)} onChange={(e) => setField("maxTrackedProducts", Number(e.target.value))} className="h-8 w-20 rounded border border-[#E2E5EB] px-2" />
                  </td>
                  <td className="px-4 py-2.5">
                    <input type="checkbox" checked={Boolean(draft.exportEnabled)} onChange={(e) => setField("exportEnabled", e.target.checked)} />
                  </td>
                  <td className="px-4 py-2.5">
                    <input type="checkbox" checked={Boolean(draft.benchmarkingEnabled)} onChange={(e) => setField("benchmarkingEnabled", e.target.checked)} />
                  </td>
                  <td className="px-4 py-2.5">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => void mutateIntel({ action: "update_plan", planKey: key, ...draft }, `Updated ${key} analytics limits.`)}
                    >
                      Save
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
