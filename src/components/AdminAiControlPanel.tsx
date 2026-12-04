"use client";

import { useCallback, useEffect, useState } from "react";
import { Cpu, TrendingUp, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface AiFeatureConfig {
  feature_key: string;
  display_name: string;
  is_enabled: boolean;
  daily_request_limit: number;
  daily_cost_limit_cents: number;
  system_prompt: string;
  model_name: string;
}

interface AiDraft {
  id: string;
  draft_type: string;
  entity_type: string;
  review_status: string;
  input_summary: Record<string, unknown>;
  created_at: string;
}

interface AdminAiControlPanelProps {
  onNotice?: (notice: { type: "info" | "error"; text: string }) => void;
}

export function AdminAiControlPanel({ onNotice }: AdminAiControlPanelProps) {
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [configs, setConfigs] = useState<AiFeatureConfig[]>([]);
  const [summary, setSummary] = useState<{
    totalRequestsToday: number;
    cachedHitsToday: number;
    totalTokensToday: number;
    totalCostCentsToday: number;
    recommendationClicks: number;
    pendingDraftsCount: number;
  } | null>(null);
  const [recentErrors, setRecentErrors] = useState<
    Array<{ id: string; feature_key: string; status: string; error_code: string | null; created_at: string }>
  >([]);
  const [drafts, setDrafts] = useState<AiDraft[]>([]);
  const [trends, setTrends] = useState<{
    scope?: string;
    popularSearches?: Array<{ query: string; count: number }>;
    trendingCategories?: Array<{ category: string; engagement: number }>;
    countryEngagement?: Array<{ country: string; engagement: number }>;
  } | null>(null);

  const [promptDrafts, setPromptDrafts] = useState<Record<string, string>>({});

  function notify(type: "info" | "error", text: string) {
    if (onNotice) onNotice({ type, text });
  }

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [aiRes, trRes] = await Promise.all([
        fetch("/api/admin/ai", { cache: "no-store" }),
        fetch("/api/ai/trends?days=30", { cache: "no-store" }),
      ]);
      if (aiRes.ok) {
        const d = await aiRes.json();
        setConfigs(d.configs ?? []);
        setSummary(d.summary ?? null);
        setRecentErrors(d.recentErrors ?? []);
        setDrafts(d.drafts ?? []);
        const pMap: Record<string, string> = {};
        for (const c of d.configs ?? []) {
          pMap[c.feature_key] = c.system_prompt ?? "";
        }
        setPromptDrafts(pMap);
      }
      if (trRes.ok) {
        setTrends(await trRes.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function toggleFeature(cfg: AiFeatureConfig) {
    setBusyId(cfg.feature_key);
    try {
      const res = await fetch("/api/admin/ai", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "feature",
          featureKey: cfg.feature_key,
          isEnabled: !cfg.is_enabled,
        }),
      });
      if (!res.ok) {
        notify("error", "Failed to toggle AI feature.");
        return;
      }
      notify("info", `${cfg.display_name} ${cfg.is_enabled ? "disabled" : "enabled"}.`);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function savePrompt(featureKey: string) {
    setBusyId(featureKey);
    try {
      const res = await fetch("/api/admin/ai", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "feature",
          featureKey,
          systemPrompt: promptDrafts[featureKey] ?? "",
        }),
      });
      if (!res.ok) {
        notify("error", "Failed to save AI prompt.");
        return;
      }
      notify("info", `Prompt updated for ${featureKey}.`);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function reviewDraft(draftId: string, decision: "approved" | "rejected") {
    setBusyId(draftId);
    try {
      const res = await fetch("/api/admin/ai", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: "draft", draftId, decision }),
      });
      if (res.ok) {
        notify("info", `AI draft ${decision}.`);
        await loadAll();
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8">
      {/* 1. AI Usage, Cost & Cache Telemetry */}
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-[#111111]">
              <Cpu className="h-5 w-5 text-[#315CF5]" />
              AI Intelligence Usage, Cost &amp; Safety Monitor
            </h2>
            <p className="text-xs text-[#6B7280]">
              Privacy-safe daily token, cache efficiency, recommendation click, and budget monitor.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh AI Telemetry"}
          </Button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
          {[
            { label: "AI Requests Today", val: summary?.totalRequestsToday ?? 0 },
            { label: "Cache Hits Today", val: summary?.cachedHitsToday ?? 0 },
            { label: "Tokens Today", val: summary?.totalTokensToday ?? 0 },
            { label: "Est. Cost ($)", val: ((summary?.totalCostCentsToday ?? 0) / 100).toFixed(4) },
            { label: "Rec/Search Clicks", val: summary?.recommendationClicks ?? 0 },
            { label: "Pending AI Drafts", val: summary?.pendingDraftsCount ?? 0 },
          ].map((k) => (
            <div key={k.label} className="rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3.5">
              <p className="text-[11px] text-[#6B7280]">{k.label}</p>
              <p className="mt-1 font-heading text-xl font-bold text-[#0F172A]">{k.val}</p>
            </div>
          ))}
        </div>
      </div>

      {/* 2. AI Feature Flags & Prompt Editor */}
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-4 text-xs">
        <h3 className="font-heading text-base font-bold text-[#111111]">
          AI Feature Governance &amp; System Prompts
        </h3>
        {configs.map((cfg) => (
          <div key={cfg.feature_key} className="rounded-xl border border-[#E5E7EB] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-semibold text-[#0F172A]">{cfg.display_name}</span>
                <span className="ml-2 font-mono text-[11px] text-[#6B7280]">
                  ({cfg.feature_key} · cap {cfg.daily_request_limit}/day)
                </span>
              </div>
              <Button
                size="sm"
                variant={cfg.is_enabled ? "outline" : "primary"}
                disabled={busyId === cfg.feature_key}
                onClick={() => void toggleFeature(cfg)}
              >
                {cfg.is_enabled ? "Disable Feature" : "Enable Feature"}
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={promptDrafts[cfg.feature_key] ?? ""}
                onChange={(e) =>
                  setPromptDrafts((prev) => ({ ...prev, [cfg.feature_key]: e.target.value }))
                }
                className="flex-1 min-w-[240px] rounded-lg border border-[#E2E5EB] px-3 py-1.5 font-mono text-[11px]"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={busyId === cfg.feature_key}
                onClick={() => void savePrompt(cfg.feature_key)}
              >
                Save Prompt
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* 3. Pending Generated Drafts & AI Errors */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
          <h3 className="font-heading text-base font-bold text-[#111111]">
            Generated Copy &amp; Categorization Review Queue ({drafts.length})
          </h3>
          <div className="mt-3 max-h-72 space-y-2.5 overflow-y-auto">
            {drafts.length === 0 ? (
              <p className="text-[#6B7280]">No AI drafts submitted yet.</p>
            ) : (
              drafts.map((d) => (
                <div key={d.id} className="rounded-xl border border-[#E5E7EB] p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold uppercase">{d.draft_type.replace("_", " ")}</span>
                    <span className="rounded bg-[#F5F7FA] px-2 py-0.5 font-mono text-[11px]">
                      {d.review_status}
                    </span>
                  </div>
                  <p className="mt-1 text-[#6B7280]">{JSON.stringify(d.input_summary)}</p>
                  <div className="mt-2 flex gap-1.5">
                    <Button size="sm" variant="primary" disabled={busyId === d.id} onClick={() => void reviewDraft(d.id, "approved")}>
                      Approve
                    </Button>
                    <Button size="sm" variant="outline" disabled={busyId === d.id} onClick={() => void reviewDraft(d.id, "rejected")}>
                      Reject
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-4">
          <div>
            <h3 className="flex items-center gap-2 font-heading text-base font-bold text-[#111111]">
              <TrendingUp className="h-4 w-4 text-[#C9A227]" />
              Internal Platform Trends Snapshot
            </h3>
            <p className="text-[11px] text-[#6B7280]">{trends?.scope}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(trends?.popularSearches ?? []).slice(0, 6).map((s) => (
                <span key={s.query} className="rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[11px] font-medium text-[#315CF5]">
                  {s.query} ({s.count})
                </span>
              ))}
              {(trends?.popularSearches ?? []).length === 0 && (
                <span className="text-[#6B7280]">No internal search events logged yet.</span>
              )}
            </div>
          </div>

          <div className="border-t border-[#E5E7EB] pt-4">
            <h4 className="flex items-center gap-1.5 font-semibold text-[#111111]">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Recent AI Guard / Error Events ({recentErrors.length})
            </h4>
            <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto">
              {recentErrors.length === 0 ? (
                <p className="text-[#6B7280]">No AI errors or safety blocks today.</p>
              ) : (
                recentErrors.map((er) => (
                  <div key={er.id} className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 font-mono text-[11px]">
                    [{er.status}] {er.feature_key}: {er.error_code ?? "error"}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
