"use client";

import { useCallback, useEffect, useState } from "react";
import { Database, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface AdminPimPanelProps {
  onNotice?: (notice: { type: "info" | "error"; text: string }) => void;
}

export function AdminPimPanel({ onNotice }: AdminPimPanelProps) {
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [kpis, setKpis] = useState<{
    totalProducts: number;
    pendingImports: number;
    approvedProducts: number;
    rejectedProducts: number;
    duplicateCandidates: number;
    incompleteListings: number;
    outdatedRecords: number;
    brokenLinks: number;
    importErrors: number;
  } | null>(null);
  const [feeds, setFeeds] = useState<Array<Record<string, unknown>>>([]);
  const [importErrorsList, setImportErrorsList] = useState<Array<Record<string, unknown>>>([]);

  function notify(type: "info" | "error", text: string) {
    if (onNotice) onNotice({ type, text });
  }

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/pim", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setKpis(d.kpis ?? null);
        setFeeds(d.feeds ?? []);
        setImportErrorsList(d.importErrorsList ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function toggleFeed(feedId: string, approve: boolean) {
    setBusyId(feedId);
    try {
      const res = await fetch("/api/admin/pim", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "feed",
          feedId,
          isApprovedSource: approve,
          isActive: approve,
        }),
      });
      if (!res.ok) {
        notify("error", "Failed to update feed approval.");
        return;
      }
      notify("info", approve ? "PIM feed approved for sync." : "PIM feed disabled.");
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8 text-xs">
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-[#111111]">
              <Database className="h-5 w-5 text-[#315CF5]" />
              Product Information Management (PIM) Health &amp; Catalog Ops
            </h2>
            <p className="text-[#6B7280]">
              Real PostgreSQL telemetry across bulk imports, duplicates, quality completeness, and
              broken official URLs.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh PIM Stats"}
          </Button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { label: "Total Products", val: kpis?.totalProducts ?? 0 },
            { label: "Pending Imports", val: kpis?.pendingImports ?? 0 },
            { label: "Approved Products", val: kpis?.approvedProducts ?? 0 },
            { label: "Rejected Products", val: kpis?.rejectedProducts ?? 0 },
            { label: "Duplicate Candidates", val: kpis?.duplicateCandidates ?? 0 },
            { label: "Incomplete (<70%)", val: kpis?.incompleteListings ?? 0 },
            { label: "Outdated (>30d)", val: kpis?.outdatedRecords ?? 0 },
            { label: "Broken Links", val: kpis?.brokenLinks ?? 0 },
            { label: "Jobs With Errors", val: kpis?.importErrors ?? 0 },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3.5">
              <p className="text-[11px] text-[#6B7280]">{item.label}</p>
              <p className="mt-1 font-heading text-xl font-bold text-[#0F172A]">{item.val}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-3">
          <h3 className="flex items-center gap-2 font-heading text-sm font-bold">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Feed &amp; Merchant API Source Approvals ({feeds.length})
          </h3>
          {feeds.length === 0 ? (
            <p className="text-[#6B7280]">No external product feeds registered yet.</p>
          ) : (
            feeds.map((f) => (
              <div key={String(f.id)} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] p-3">
                <div>
                  <p className="font-semibold text-[#0F172A]">{String(f.feed_name)}</p>
                  <p className="text-[#6B7280]">{String(f.feed_url)}</p>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="primary" disabled={busyId === String(f.id)} onClick={() => void toggleFeed(String(f.id), true)}>
                    Approve
                  </Button>
                  <Button size="sm" variant="outline" disabled={busyId === String(f.id)} onClick={() => void toggleFeed(String(f.id), false)}>
                    Disable
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-3">
          <h3 className="flex items-center gap-2 font-heading text-sm font-bold">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Recent Import Job Error Reports ({importErrorsList.length})
          </h3>
          {importErrorsList.length === 0 ? (
            <p className="text-[#6B7280]">No import jobs reported row errors.</p>
          ) : (
            importErrorsList.map((er) => (
              <div key={String(er.id)} className="rounded-xl border border-amber-200 bg-amber-50/40 p-3">
                <p className="font-semibold">
                  {String(er.file_name)} — {String(er.error_count)} errors ({String(er.status)})
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
