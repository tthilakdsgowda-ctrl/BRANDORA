"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  GitCompare,
  History,
  Layers,
  Link2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { PIM_TARGET_FIELDS, type PimTargetField } from "@/lib/pim/spreadsheet";

interface PimProduct {
  id: string;
  title: string;
  sku: string | null;
  model_number: string | null;
  price_cents: number;
  currency: string;
  availability: string;
  listing_status: string;
  quality_score: number;
  has_broken_url: boolean;
  official_store_url: string;
  product_variations?: Array<{
    id: string;
    sku: string;
    size: string;
    color: string;
    model_variant: string;
    availability: string;
  }>;
  qualityReport?: {
    score: number;
    missingFields: string[];
    suggestions: string[];
    validationStatus: string;
    authenticityDisclaimer: string;
  };
}

interface PreviewPayload {
  fileName: string;
  sourceType: string;
  headers: string[];
  suggestedMapping: Partial<Record<PimTargetField, string>>;
  totalRows: number;
  previewDuplicateCount: number;
  previewErrors: string[];
  sampleRows: Array<{
    rowNumber: number;
    mapped: Record<string, string>;
    valid: boolean;
    errors: string[];
  }>;
}

export function BrandPimConsole({ brandId }: { brandId: string }) {
  const [subTab, setSubTab] = useState<"catalog" | "import" | "duplicates" | "sync">("catalog");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: "info" | "error"; text: string } | null>(null);

  // Paginated Catalog State
  const [products, setProducts] = useState<PimProduct[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [q, setQ] = useState("");
  const [incompleteOnly, setIncompleteOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Bulk Edit Fields
  const [bulkPrice, setBulkPrice] = useState("");
  const [bulkAvail, setBulkAvail] = useState("");

  // Add Variation Fields
  const [varProdId, setVarProdId] = useState("");
  const [varSku, setVarSku] = useState("");
  const [varSize, setVarSize] = useState("");
  const [varColor, setVarColor] = useState("");
  const [varModel, setVarModel] = useState("");

  // Import Wizard State
  const [importFile, setImportFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewPayload | null>(null);
  const [mapping, setMapping] = useState<Partial<Record<PimTargetField, string>>>({});
  const [jobs, setJobs] = useState<Array<Record<string, unknown>>>([]);

  // Duplicates & Sync State
  const [duplicates, setDuplicates] = useState<Array<Record<string, unknown>>>([]);
  const [feeds, setFeeds] = useState<Array<Record<string, unknown>>>([]);
  const [syncLogs, setSyncLogs] = useState<Array<Record<string, unknown>>>([]);
  const [historyRows, setHistoryRows] = useState<Array<Record<string, unknown>>>([]);

  const [feedName, setFeedName] = useState("");
  const [feedType, setFeedType] = useState("scheduled_feed");
  const [feedUrl, setFeedUrl] = useState("");

  const loadCatalog = useCallback(async () => {
    const qs = new URLSearchParams({
      brandId,
      page: String(page),
      limit: "10",
      q,
      incompleteOnly: String(incompleteOnly),
    });
    const res = await fetch(`/api/pim/products?${qs.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setProducts(d.products ?? []);
      setTotalPages(d.pagination?.totalPages ?? 1);
    }
  }, [brandId, page, q, incompleteOnly]);

  const loadMeta = useCallback(async () => {
    const [jobsRes, dupRes, syncRes] = await Promise.all([
      fetch(`/api/pim/import?brandId=${encodeURIComponent(brandId)}`, { cache: "no-store" }),
      fetch(`/api/pim/duplicates?brandId=${encodeURIComponent(brandId)}`, { cache: "no-store" }),
      fetch(`/api/pim/sync?brandId=${encodeURIComponent(brandId)}`, { cache: "no-store" }),
    ]);
    if (jobsRes.ok) {
      const j = await jobsRes.json();
      setJobs(j.jobs ?? []);
    }
    if (dupRes.ok) {
      const d = await dupRes.json();
      setDuplicates(d.duplicates ?? []);
    }
    if (syncRes.ok) {
      const s = await syncRes.json();
      setFeeds(s.feeds ?? []);
      setSyncLogs(s.syncLogs ?? []);
      setHistoryRows(s.history ?? []);
    }
  }, [brandId]);

  useEffect(() => {
    void loadCatalog();
    void loadMeta();
  }, [loadCatalog, loadMeta]);

  async function runPreview() {
    if (!importFile) return;
    setBusy(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append("brandId", brandId);
      fd.append("mode", "preview");
      fd.append("file", importFile);
      const res = await fetch("/api/pim/import", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: data.error ?? "Preview failed." });
        return;
      }
      setPreview(data);
      setMapping(data.suggestedMapping ?? {});
      setNotice({
        type: "info",
        text: `Preview ready: ${data.totalRows} rows parsed. Review column mapping and run import.`,
      });
    } finally {
      setBusy(false);
    }
  }

  async function executeImport() {
    if (!importFile) return;
    setBusy(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append("brandId", brandId);
      fd.append("mode", "execute");
      fd.append("mapping", JSON.stringify(mapping));
      fd.append("file", importFile);
      const res = await fetch("/api/pim/import", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: data.error ?? "Bulk import failed." });
        return;
      }
      setNotice({
        type: "info",
        text: `Import finished (${data.job?.status}): created ${data.job?.created_count ?? 0}, flagged ${data.job?.duplicate_flagged_count ?? 0} duplicates, errors ${data.job?.error_count ?? 0}.`,
      });
      setPreview(null);
      setImportFile(null);
      await loadCatalog();
      await loadMeta();
    } finally {
      setBusy(false);
    }
  }

  async function runBulkEdit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      const res = await fetch("/api/pim/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId,
          action: "bulk_update",
          productIds: selectedIds,
          priceDollars: bulkPrice || undefined,
          availability: bulkAvail || undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: d.error ?? "Bulk update failed." });
        return;
      }
      setNotice({ type: "info", text: `Updated ${d.updatedCount} products and logged history.` });
      setSelectedIds([]);
      setBulkPrice("");
      setBulkAvail("");
      await loadCatalog();
      await loadMeta();
    } finally {
      setBusy(false);
    }
  }

  async function addVariation(e: React.FormEvent) {
    e.preventDefault();
    if (!varProdId || !varSku) return;
    const prod = products.find((p) => p.id === varProdId);
    setBusy(true);
    try {
      const res = await fetch("/api/pim/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId,
          action: "add_variation",
          productId: varProdId,
          sku: varSku,
          size: varSize,
          color: varColor,
          modelVariant: varModel,
          priceCents: prod?.price_cents ?? 0,
          currency: prod?.currency ?? "USD",
        }),
      });
      if (res.ok) {
        setVarSku("");
        setVarSize("");
        setVarColor("");
        setVarModel("");
        setNotice({ type: "info", text: "Variation added." });
        await loadCatalog();
      }
    } finally {
      setBusy(false);
    }
  }

  async function resolveDuplicate(candidateId: string, decision: string) {
    setBusy(true);
    try {
      const res = await fetch("/api/pim/duplicates", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateId, decision }),
      });
      if (res.ok) {
        setNotice({ type: "info", text: `Duplicate review saved: ${decision}.` });
        await loadMeta();
        await loadCatalog();
      }
    } finally {
      setBusy(false);
    }
  }

  async function registerFeed(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/pim/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId,
          action: "register_feed",
          feedName,
          sourceType: feedType,
          feedUrl,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: d.error ?? "Unable to register feed." });
        return;
      }
      setFeedName("");
      setFeedUrl("");
      setNotice({
        type: "info",
        text: "Feed submitted. Admin approval is required before scheduled synchronization activates.",
      });
      await loadMeta();
    } finally {
      setBusy(false);
    }
  }

  async function checkBrokenUrls() {
    setBusy(true);
    try {
      const res = await fetch("/api/pim/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId, action: "check_broken_urls" }),
      });
      const d = await res.json();
      if (res.ok) {
        setNotice({
          type: "info",
          text: `Checked ${d.checked} store links; ${d.brokenUrlsDetected} flagged broken.`,
        });
        await loadCatalog();
        await loadMeta();
      }
    } finally {
      setBusy(false);
    }
  }

  async function runAiSuggest(p: PimProduct) {
    setBusy(true);
    try {
      const res = await fetch("/api/ai/categorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: p.id,
          title: p.title,
          description: p.sku || p.title,
        }),
      });
      const d = await res.json();
      if (res.ok && d.suggestion) {
        setNotice({
          type: "info",
          text: `AI Suggestion (pending review): ${d.suggestion.suggestedCategory} -> ${d.suggestion.suggestedSubcategory} | Tags: ${d.suggestion.suggestedTags.join(", ")}`,
        });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 text-xs">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "catalog", label: "Catalog, Quality & Variations", icon: Layers },
          { id: "import", label: "CSV / Excel Bulk Import", icon: FileSpreadsheet },
          { id: "duplicates", label: `Duplicate Review (${duplicates.length})`, icon: GitCompare },
          { id: "sync", label: "Feeds, Sync & Audit History", icon: History },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id as typeof subTab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-semibold transition ${
                subTab === item.id
                  ? "bg-[#0F172A] text-white"
                  : "border border-[#E2E5EB] bg-white text-[#111111]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 text-[#C9A227]" />
              {item.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 ${
            notice.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {notice.type === "error" ? (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* 1. PAGINATED CATALOGUE, QUALITY SCORES & VARIATIONS */}
      {subTab === "catalog" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5EB] bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Search SKU, Model, or Name..."
                className="rounded-lg border border-[#E2E5EB] px-3 py-1.5"
              />
              <label className="flex items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={incompleteOnly}
                  onChange={(e) => {
                    setIncompleteOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                Incomplete (&lt;85%)
              </label>
            </div>
            <p className="text-[11px] text-[#6B7280]">
              Quality score reflects listing data completeness only, not product authenticity.
            </p>
          </div>

          {selectedIds.length > 0 && (
            <form
              onSubmit={runBulkEdit}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-[#315CF5] bg-[#EEF2FF] p-3"
            >
              <span className="font-semibold text-[#0F172A]">
                {selectedIds.length} selected:
              </span>
              <input
                type="number"
                step="0.01"
                value={bulkPrice}
                onChange={(e) => setBulkPrice(e.target.value)}
                placeholder="New Price ($)"
                className="w-28 rounded border border-[#E2E5EB] bg-white px-2.5 py-1"
              />
              <select
                value={bulkAvail}
                onChange={(e) => setBulkAvail(e.target.value)}
                className="rounded border border-[#E2E5EB] bg-white px-2.5 py-1"
              >
                <option value="">Keep Availability</option>
                <option value="in_stock">in_stock</option>
                <option value="out_of_stock">out_of_stock</option>
                <option value="limited_edition">limited_edition</option>
                <option value="pre_order">pre_order</option>
              </select>
              <Button type="submit" size="sm" variant="primary" disabled={busy}>
                Apply Bulk Edit
              </Button>
            </form>
          )}

          <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                  <th className="px-3 py-2.5">Sel</th>
                  <th className="px-3 py-2.5">Product / SKU / Model</th>
                  <th className="px-3 py-2.5">Price &amp; Stock</th>
                  <th className="px-3 py-2.5">Quality Score</th>
                  <th className="px-3 py-2.5">Variations &amp; AI</th>
                </tr>
              </thead>
              <tbody>
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#6B7280]">
                      No products in paginated view. Upload a CSV/Excel catalog or add products.
                    </td>
                  </tr>
                ) : (
                  products.map((p) => (
                    <tr key={p.id} className="border-b border-[#ECEEF2] last:border-none">
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, p.id]
                                : prev.filter((id) => id !== p.id)
                            )
                          }
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-[#111111]">{p.title}</p>
                        <p className="font-mono text-[11px] text-[#6B7280]">
                          SKU: {p.sku || "—"} · Model: {p.model_number || "—"}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold">
                          ${(p.price_cents / 100).toFixed(2)} {p.currency}
                        </p>
                        <p className="text-[#6B7280]">{p.availability}</p>
                        {p.has_broken_url && (
                          <span className="font-semibold text-rose-600">Broken URL flagged</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold ${
                            (p.qualityReport?.score ?? p.quality_score) >= 85
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {p.qualityReport?.score ?? p.quality_score}% ({p.qualityReport?.validationStatus ?? "check"})
                        </span>
                        {p.qualityReport && p.qualityReport.missingFields.length > 0 && (
                          <p className="mt-1 text-[10px] text-[#6B7280]">
                            Missing: {p.qualityReport.missingFields.slice(0, 3).join(", ")}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 space-y-1">
                        <p>{p.product_variations?.length ?? 0} variations</p>
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAiSuggest(p)}>
                          <Sparkles className="mr-1 h-3 w-3" />
                          AI Tags
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-[#6B7280]">
            <span>Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>

          {products.length > 0 && (
            <form onSubmit={addVariation} className="rounded-2xl border border-[#E2E5EB] bg-white p-4 space-y-3">
              <h3 className="font-heading text-sm font-bold">Add Product Variation (Size / Color / Model)</h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                <select required value={varProdId} onChange={(e) => setVarProdId(e.target.value)} className="rounded border border-[#E2E5EB] bg-white px-2.5 py-1.5">
                  <option value="">Select Product *</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
                <input required value={varSku} onChange={(e) => setVarSku(e.target.value)} placeholder="Variant SKU *" className="rounded border border-[#E2E5EB] px-2.5 py-1.5" />
                <input value={varSize} onChange={(e) => setVarSize(e.target.value)} placeholder="Size (e.g. L, 42)" className="rounded border border-[#E2E5EB] px-2.5 py-1.5" />
                <input value={varColor} onChange={(e) => setVarColor(e.target.value)} placeholder="Color (e.g. Obsidian)" className="rounded border border-[#E2E5EB] px-2.5 py-1.5" />
                <input value={varModel} onChange={(e) => setVarModel(e.target.value)} placeholder="Model Edition" className="rounded border border-[#E2E5EB] px-2.5 py-1.5" />
              </div>
              <Button type="submit" size="sm" variant="outline" disabled={busy}>Add Variation</Button>
            </form>
          )}
        </div>
      )}

      {/* 2. BULK IMPORT WIZARD (CSV / EXCEL) */}
      {subTab === "import" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-4">
            <h3 className="font-heading text-base font-bold">Upload CSV or Excel (.xlsx) Product Catalog</h3>
            <p className="text-[#6B7280]">
              Supports up to 2,000 rows per batch (5MB max) with automatic column mapping,
              row-level error validation, and duplicate flagging.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept=".csv,.xlsx"
                onChange={(e) => {
                  setImportFile(e.target.files?.[0] ?? null);
                  setPreview(null);
                }}
              />
              <Button size="sm" variant="primary" disabled={!importFile || busy} onClick={() => void runPreview()}>
                Preview &amp; Map Columns
              </Button>
            </div>

            {preview && (
              <div className="space-y-4 rounded-xl border border-[#E2E5EB] bg-[#F5F7FA] p-4">
                <p className="font-semibold">
                  File: {preview.fileName} ({preview.totalRows} rows) · Preview duplicates:{" "}
                  {preview.previewDuplicateCount} · Validation errors: {preview.previewErrors.length}
                </p>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {PIM_TARGET_FIELDS.map((field) => (
                    <div key={field} className="flex flex-col gap-1">
                      <label className="font-mono text-[10px] uppercase text-[#6B7280]">{field}</label>
                      <select
                        value={mapping[field] ?? ""}
                        onChange={(e) =>
                          setMapping((prev) => ({ ...prev, [field]: e.target.value }))
                        }
                        className="rounded border border-[#E2E5EB] bg-white px-2 py-1"
                      >
                        <option value="">-- Unmapped --</option>
                        {preview.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                {preview.previewErrors.length > 0 && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-700">
                    {preview.previewErrors.slice(0, 5).map((er, i) => <p key={i}>{er}</p>)}
                  </div>
                )}

                <Button size="sm" variant="primary" disabled={busy} onClick={() => void executeImport()}>
                  Execute Batch Import ({preview.totalRows} rows)
                </Button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-2">
            <h3 className="font-heading text-sm font-bold">Import Job History</h3>
            {jobs.length === 0 ? (
              <p className="text-[#6B7280]">No bulk import jobs yet.</p>
            ) : (
              jobs.map((j) => (
                <div key={String(j.id)} className="flex flex-wrap items-center justify-between rounded-lg border border-[#E5E7EB] px-3 py-2">
                  <span>
                    <strong>{String(j.file_name)}</strong> ({String(j.source_type)}) — created{" "}
                    {String(j.created_count)}, dupes {String(j.duplicate_flagged_count)}, errors{" "}
                    {String(j.error_count)}
                  </span>
                  <span className="rounded bg-[#F5F7FA] px-2 py-0.5 font-mono">{String(j.status)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 3. DUPLICATE CANDIDATE REVIEW */}
      {subTab === "duplicates" && (
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-3">
          <h3 className="font-heading text-base font-bold">
            Duplicate Product Review Queue (Manual Review Enforced)
          </h3>
          {duplicates.length === 0 ? (
            <p className="text-[#6B7280]">No pending duplicate product candidates.</p>
          ) : (
            duplicates.map((d) => (
              <div key={String(d.id)} className="rounded-xl border border-[#E5E7EB] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    Match: {String(d.match_reason)} ({String(d.confidence_score)}% confidence)
                  </span>
                  <span className="font-mono text-[#6B7280]">{String(d.candidate_title)}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="primary" disabled={busy} onClick={() => void resolveDuplicate(String(d.id), "confirmed_duplicate_merged")}>
                    Confirm Duplicate &amp; Archive Copy
                  </Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void resolveDuplicate(String(d.id), "kept_separate")}>
                    Keep Separate
                  </Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void resolveDuplicate(String(d.id), "dismissed")}>
                    Dismiss
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 4. PRODUCT SYNCHRONIZATION & CHANGE HISTORY */}
      {subTab === "sync" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form onSubmit={registerFeed} className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-3">
              <h3 className="flex items-center gap-2 font-heading text-sm font-bold">
                <Link2 className="h-4 w-4 text-[#315CF5]" />
                Connect Scheduled Feed / Merchant API
              </h3>
              <input required value={feedName} onChange={(e) => setFeedName(e.target.value)} placeholder="Feed Name (e.g. Official Shopify Feed)" className="w-full rounded border border-[#E2E5EB] px-3 py-1.5" />
              <select value={feedType} onChange={(e) => setFeedType(e.target.value)} className="w-full rounded border border-[#E2E5EB] bg-white px-3 py-1.5">
                <option value="scheduled_feed">Scheduled JSON/CSV Feed</option>
                <option value="merchant_api">Approved Merchant API</option>
              </select>
              <input required type="url" value={feedUrl} onChange={(e) => setFeedUrl(e.target.value)} placeholder="https://store.example/catalog.json" className="w-full rounded border border-[#E2E5EB] px-3 py-1.5" />
              <div className="flex gap-2">
                <Button type="submit" size="sm" variant="primary" disabled={busy}>Register Feed</Button>
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void checkBrokenUrls()}>
                  <RefreshCw className="mr-1 h-3 w-3" />
                  Scan Broken URLs
                </Button>
              </div>
            </form>

            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-2">
              <h3 className="font-heading text-sm font-bold">Connected Feeds &amp; Sync Logs</h3>
              {feeds.map((f) => (
                <div key={String(f.id)} className="rounded-lg border border-[#E5E7EB] p-2.5">
                  <p className="font-semibold">{String(f.feed_name)} ({f.is_approved_source ? "Approved" : "Pending Admin Approval"})</p>
                  <p className="text-[#6B7280]">{String(f.feed_url)}</p>
                </div>
              ))}
              {syncLogs.map((l) => (
                <div key={String(l.id)} className="rounded-lg bg-[#F5F7FA] px-3 py-2 font-mono text-[11px]">
                  [{String(l.status)}] checked {String(l.items_checked)} · prices {String(l.prices_updated)} · broken {String(l.broken_urls_detected)}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-2">
            <h3 className="font-heading text-sm font-bold">Product Price, Availability &amp; Field Change History</h3>
            {historyRows.length === 0 ? (
              <p className="text-[#6B7280]">No field modifications recorded yet.</p>
            ) : (
              historyRows.slice(0, 15).map((h) => (
                <div key={String(h.id)} className="flex flex-wrap justify-between border-b border-[#ECEEF2] py-2">
                  <span>
                    <strong>{(h.products as { title?: string } | null)?.title ?? "Product"}</strong> ({String(h.change_source)}):{" "}
                    ${((Number(h.previous_price_cents ?? 0)) / 100).toFixed(2)} → ${((Number(h.new_price_cents ?? 0)) / 100).toFixed(2)} ·{" "}
                    {String(h.previous_availability ?? "—")} → {String(h.new_availability ?? "—")}
                  </span>
                  <span className="text-[#6B7280]">{String(h.synced_at).slice(0, 10)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
