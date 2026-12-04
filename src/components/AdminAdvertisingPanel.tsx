"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Loader2,
  PauseCircle,
  RefreshCw,
  ShieldAlert,
  Users,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { SponsoredBadge } from "@/components/ui/Badge";
import {
  ALLOWED_AD_CURRENCIES,
  DEFAULT_AD_PRICING,
  formatAdCurrency,
  FORMAT_LABELS,
  type AdFormatKey,
  type AdPricingConfig,
} from "@/lib/advertising/config";

interface AdminAdvertisingPanelProps {
  onNotice: (notice: { type: "success" | "info" | "error"; text: string }) => void;
}

export function AdminAdvertisingPanel({ onNotice }: AdminAdvertisingPanelProps) {
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<"campaigns" | "advertisers" | "placements" | "finance" | "anomalies" | "complaints" | "privacy">("campaigns");
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [reasonInput, setReasonInput] = useState("");
  const [budgetDrafts, setBudgetDrafts] = useState<Record<string, string>>({});
  const [pricingDrafts, setPricingDrafts] = useState<Record<string, Record<string, string | boolean>>>({});
  const [retentionDays, setRetentionDays] = useState("180");
  const [requireConsent, setRequireConsent] = useState(true);
  const [slaHours, setSlaHours] = useState("24");

  const loadPanel = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/advertising");
      const json = await res.json();
      if (!res.ok) {
        onNotice({ type: "error", text: json.error ?? "Failed to load advertising control center." });
        return;
      }
      setData(json);
      if (json.privacySettings) {
        setRetentionDays(String(json.privacySettings.retention_days ?? 180));
        setRequireConsent(json.privacySettings.require_tracking_consent !== false);
        setSlaHours(String(json.privacySettings.moderation_sla_hours ?? 24));
      }
    } catch {
      onNotice({ type: "error", text: "Network error loading advertising console." });
    } finally {
      setLoading(false);
    }
  }, [onNotice]);

  useEffect(() => {
    void loadPanel();
  }, [loadPanel]);

  const mutateAdminAd = async (url: string, method: string, body: Record<string, unknown>, okText: string) => {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      onNotice({ type: "error", text: json.error ?? "Operation failed." });
      return;
    }
    onNotice({ type: "success", text: okText });
    setReasonInput("");
    await loadPanel();
  };

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-[#E2E5EB] bg-white p-12 text-sm text-[#6B7280]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#315CF5]" />
        Loading Global Advertising Network Admin Console...
      </div>
    );
  }

  const kpis = (data?.kpis as Record<string, number> | undefined) ?? {};
  const advertisers = (data?.advertisers as Record<string, unknown>[] | undefined) ?? [];
  const campaigns = (data?.campaigns as Record<string, unknown>[] | undefined) ?? [];
  const placements = (data?.placements as AdPricingConfig[] | undefined) ?? DEFAULT_AD_PRICING;
  const anomalies = (data?.anomalies as Record<string, unknown>[] | undefined) ?? [];
  const complaints = (data?.complaints as Record<string, unknown>[] | undefined) ?? [];
  const payments = (data?.payments as Record<string, unknown>[] | undefined) ?? [];
  const auditLogs = (data?.auditLogs as Record<string, unknown>[] | undefined) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5EB] bg-white p-5">
        <div>
          <h2 className="font-heading text-lg font-bold text-[#111111]">Global Advertising Network Governance</h2>
          <p className="text-xs text-[#6B7280]">
            Moderate advertisers &amp; campaign creatives, configure 8 placement slots, track invalid traffic anomalies, refunds, and privacy policies.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void loadPanel()}>
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#6B7280]"><span>Advertisers</span><Users className="h-4 w-4 text-[#315CF5]" /></div>
          <p className="mt-1 font-heading text-2xl font-bold">{kpis.totalAdvertisers ?? 0}</p>
          <p className="text-[11px] text-[#6B7280]">{kpis.pendingAdvertisers ?? 0} pending review</p>
        </div>
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#6B7280]"><span>Campaigns</span><CheckCircle2 className="h-4 w-4 text-emerald-600" /></div>
          <p className="mt-1 font-heading text-2xl font-bold">{kpis.activeCampaigns ?? 0} active</p>
          <p className="text-[11px] text-[#6B7280]">{kpis.pendingCampaigns ?? 0} awaiting review/payment</p>
        </div>
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#6B7280]"><span>Ad Revenue</span><CreditCard className="h-4 w-4 text-[#C9A45C]" /></div>
          <p className="mt-1 font-heading text-2xl font-bold">{formatAdCurrency(kpis.grossAdRevenueCents ?? 0)}</p>
          <p className="text-[11px] text-[#6B7280]">Refunded: {formatAdCurrency(kpis.refundedAdCents ?? 0)}</p>
        </div>
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#6B7280]"><span>Security &amp; Disputes</span><AlertTriangle className="h-4 w-4 text-amber-600" /></div>
          <p className="mt-1 font-heading text-2xl font-bold">{kpis.flaggedAnomalies ?? 0} anomalies</p>
          <p className="text-[11px] text-[#6B7280]">{kpis.openComplaints ?? 0} open complaints</p>
        </div>
      </div>

      {/* Sub-navigation + shared reason box */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["campaigns", `Campaigns (${campaigns.length})`],
              ["advertisers", `Advertisers (${advertisers.length})`],
              ["placements", `Placements & Pricing (${placements.length})`],
              ["finance", `Payments & Refunds (${payments.length})`],
              ["anomalies", `Traffic Anomalies (${anomalies.length})`],
              ["complaints", `Complaints (${complaints.length})`],
              ["privacy", "Privacy & Audit Log"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                subTab === id ? "bg-[#111111] text-white" : "border border-[#E2E5EB] bg-white text-[#4B5563]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          value={reasonInput}
          onChange={(e) => setReasonInput(e.target.value)}
          placeholder="Moderation/refund reason note (min 3 chars for reject/pause/suspend)"
          className="h-9 w-full max-w-sm rounded-lg border border-[#E2E5EB] px-3 text-xs"
        />
      </div>

      {/* Campaigns Moderation + Creative Preview */}
      {subTab === "campaigns" && (
        <div className="space-y-3">
          {campaigns.map((c) => {
            const ad = Array.isArray(c.advertisements) ? (c.advertisements[0] as Record<string, unknown> | undefined) : undefined;
            const metrics = (c.metrics as Record<string, number> | undefined) ?? {};
            const cid = String(c.id);
            const curBudgetUsd = budgetDrafts[cid] ?? String(Math.round(Number(c.budget_cents ?? 0) / 100));

            return (
              <div key={cid} className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <SponsoredBadge />
                      <span className="font-heading text-base font-bold text-[#111111]">{String(c.name)}</span>
                      <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[11px] font-semibold">
                        {String(c.campaign_status)}
                      </span>
                      <span className="text-xs text-[#6B7280]">
                        Pay: {String(c.payment_status)} · Mod: {String(c.approval_status)}
                      </span>
                    </div>
                    <p className="text-xs text-[#6B7280]">
                      Format: {FORMAT_LABELS[c.format_key as AdFormatKey] ?? String(c.format_key)} ({String(ad?.placement ?? "homepage")}) ·{" "}
                      {String(c.start_date).slice(0, 10)} → {String(c.end_date).slice(0, 10)} ·{" "}
                      {metrics.impressions ?? 0} imp · {metrics.clicks ?? 0} clk · {(metrics.ctrPercent ?? 0).toFixed(2)}% CTR
                    </p>
                    {ad && (
                      <div className="mt-2 flex items-center gap-3 rounded-xl border border-[#ECEEF2] bg-[#F9FAFB] p-3 text-xs">
                        {typeof ad.creative_url === "string" && ad.creative_url && (
                          <img src={ad.creative_url} alt="Creative" className="h-12 w-16 rounded object-cover" />
                        )}
                        <div>
                          <div className="font-semibold text-[#111111]">{String(ad.headline)}</div>
                          <div className="text-[#6B7280]">{String(ad.target_url)}</div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="primary" onClick={() => void mutateAdminAd("/api/admin/approvals", "POST", { entityType: "campaign", id: cid, decision: "approved" }, "Campaign approved.")}>
                        Approve
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void mutateAdminAd("/api/admin/approvals", "POST", { entityType: "campaign", id: cid, decision: "paused", reason: reasonInput || "Paused by admin moderation" }, "Campaign paused.")}>
                        <PauseCircle className="mr-1 h-3.5 w-3.5" />
                        Pause
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void mutateAdminAd("/api/admin/approvals", "POST", { entityType: "campaign", id: cid, decision: "rejected", reason: reasonInput || "Does not meet BRANDORA policy standards" }, "Campaign rejected.")}>
                        <XCircle className="mr-1 h-3.5 w-3.5" />
                        Reject
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void mutateAdminAd("/api/admin/advertising", "PATCH", { target: "terminate_campaign", id: cid, reason: reasonInput || "Terminated by admin" }, "Campaign terminated.")}>
                        Terminate
                      </Button>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs">
                      <span>Budget ($):</span>
                      <input type="number" value={curBudgetUsd} onChange={(e) => setBudgetDrafts((prev) => ({ ...prev, [cid]: e.target.value }))} className="h-7 w-20 rounded border border-[#E2E5EB] px-2" />
                      <Button size="sm" variant="outline" onClick={() => void mutateAdminAd("/api/admin/advertising", "PATCH", { target: "campaign_budget", id: cid, budgetCents: Math.round(Number(curBudgetUsd) * 100), reason: reasonInput || "Admin budget adjustment" }, "Budget updated.")}>
                        Set
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          {campaigns.length === 0 && <p className="rounded-2xl border border-[#E2E5EB] bg-white p-8 text-center text-xs text-[#6B7280]">No campaigns submitted yet.</p>}
        </div>
      )}

      {/* Advertisers Review */}
      {subTab === "advertisers" && (
        <div className="space-y-3">
          {advertisers.map((av) => {
            const aid = String(av.id);
            return (
              <div key={aid} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E5EB] bg-white p-4 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-heading text-sm font-bold text-[#111111]">{String(av.company_name)}</span>
                    <span className="rounded-full bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#315CF5]">{String(av.status)}</span>
                    <span className="text-[#6B7280]">{String(av.business_type)} · {String(av.country)}</span>
                  </div>
                  <p className="text-[#6B7280]">{String(av.website_url)} · {String(av.contact_email)}</p>
                  {av.verification_doc_path && <p className="text-[#4B5563]">Evidence: {String(av.verification_doc_path)}</p>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="primary" onClick={() => void mutateAdminAd("/api/admin/advertising", "PATCH", { target: "advertiser", id: aid, status: "approved" }, "Advertiser approved.")}>Approve</Button>
                  <Button size="sm" variant="outline" onClick={() => void mutateAdminAd("/api/admin/advertising", "PATCH", { target: "advertiser", id: aid, status: "restricted", reason: reasonInput || "Account restricted pending verification" }, "Advertiser restricted.")}>Restrict</Button>
                  <Button size="sm" variant="outline" onClick={() => void mutateAdminAd("/api/admin/advertising", "PATCH", { target: "advertiser", id: aid, status: "suspended", reason: reasonInput || "Suspended for policy violation" }, "Advertiser suspended.")}>Suspend</Button>
                  <Button size="sm" variant="ghost" onClick={() => void mutateAdminAd("/api/admin/advertising", "PATCH", { target: "advertiser", id: aid, status: "rejected", reason: reasonInput || "Verification rejected" }, "Advertiser rejected.")}>Reject</Button>
                </div>
              </div>
            );
          })}
          {advertisers.length === 0 && <p className="rounded-2xl border border-[#E2E5EB] bg-white p-8 text-center text-xs text-[#6B7280]">No standalone advertiser applications yet.</p>}
        </div>
      )}

      {/* Placements, Pricing Models, Inventory & Country Pricing */}
      {subTab === "placements" && (
        <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase text-[#6B7280]">
                <th className="px-3 py-3">Format &amp; Placement</th>
                <th className="px-3 py-3">Model</th>
                <th className="px-3 py-3">Base ($)</th>
                <th className="px-3 py-3">CPC ($)</th>
                <th className="px-3 py-3">CPM ($)</th>
                <th className="px-3 py-3">Inventory</th>
                <th className="px-3 py-3">Currency</th>
                <th className="px-3 py-3">Enabled</th>
                <th className="px-3 py-3">Save</th>
              </tr>
            </thead>
            <tbody>
              {placements.map((cfg) => {
                const draft = pricingDrafts[cfg.format_key] ?? {
                  pricingModel: cfg.pricing_model ?? "flat_rate",
                  baseDollars: String(Math.round(cfg.base_price_cents / 100)),
                  cpcCents: String(cfg.cpc_cents ?? 50),
                  cpmCents: String(cfg.cpm_cents ?? 800),
                  inventoryLimit: String(cfg.inventory_limit ?? 4),
                  currency: cfg.currency,
                  isActive: cfg.is_active,
                };
                const setField = (k: string, v: string | boolean) =>
                  setPricingDrafts((prev) => ({ ...prev, [cfg.format_key]: { ...draft, [k]: v } }));

                return (
                  <tr key={cfg.format_key} className="border-b border-[#ECEEF2] last:border-none">
                    <td className="px-3 py-2.5">
                      <div className="font-semibold">{cfg.label}</div>
                      <div className="text-[11px] uppercase text-[#6B7280]">{cfg.placement}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <select value={String(draft.pricingModel)} onChange={(e) => setField("pricingModel", e.target.value)} className="h-8 rounded border border-[#E2E5EB] bg-white px-2">
                        <option value="flat_rate">flat_rate</option>
                        <option value="cpc">cpc</option>
                        <option value="cpm">cpm</option>
                      </select>
                    </td>
                    <td className="px-3 py-2.5">
                      <input type="number" value={String(draft.baseDollars)} onChange={(e) => setField("baseDollars", e.target.value)} className="h-8 w-20 rounded border border-[#E2E5EB] px-2" />
                    </td>
                    <td className="px-3 py-2.5">
                      <input type="number" value={String(draft.cpcCents)} onChange={(e) => setField("cpcCents", e.target.value)} title="CPC in cents" className="h-8 w-16 rounded border border-[#E2E5EB] px-2" />
                    </td>
                    <td className="px-3 py-2.5">
                      <input type="number" value={String(draft.cpmCents)} onChange={(e) => setField("cpmCents", e.target.value)} title="CPM in cents" className="h-8 w-16 rounded border border-[#E2E5EB] px-2" />
                    </td>
                    <td className="px-3 py-2.5">
                      <input type="number" min={1} max={50} value={String(draft.inventoryLimit)} onChange={(e) => setField("inventoryLimit", e.target.value)} className="h-8 w-14 rounded border border-[#E2E5EB] px-2" />
                    </td>
                    <td className="px-3 py-2.5">
                      <select value={String(draft.currency)} onChange={(e) => setField("currency", e.target.value)} className="h-8 rounded border border-[#E2E5EB] bg-white px-2">
                        {ALLOWED_AD_CURRENCIES.map((cur) => <option key={cur} value={cur}>{cur}</option>)}
                      </select>
                    </td>
                    <td className="px-3 py-2.5">
                      <input type="checkbox" checked={Boolean(draft.isActive)} onChange={(e) => setField("isActive", e.target.checked)} />
                    </td>
                    <td className="px-3 py-2.5">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() =>
                          void mutateAdminAd(
                            "/api/advertising/pricing",
                            "PATCH",
                            {
                              formatKey: cfg.format_key,
                              pricingModel: draft.pricingModel,
                              basePriceDollars: Number(draft.baseDollars),
                              cpcCents: Number(draft.cpcCents),
                              cpmCents: Number(draft.cpmCents),
                              inventoryLimit: Number(draft.inventoryLimit),
                              currency: draft.currency,
                              isActive: Boolean(draft.isActive),
                            },
                            `Saved placement config for ${cfg.label}.`
                          )
                        }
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
      )}

      {/* Finance & Refunds */}
      {subTab === "finance" && (
        <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Refund</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={String(p.id)} className="border-b border-[#ECEEF2] last:border-none">
                  <td className="px-4 py-3 font-mono font-semibold">{String(p.invoice_number ?? String(p.id).slice(0, 8))}</td>
                  <td className="px-4 py-3">{String((p.campaigns as { name?: string } | null)?.name ?? "Campaign")}</td>
                  <td className="px-4 py-3 uppercase">{String(p.provider ?? "stripe")}</td>
                  <td className="px-4 py-3 font-semibold">{formatAdCurrency(Number(p.amount_cents ?? 0), String(p.currency ?? "USD"))}</td>
                  <td className="px-4 py-3 capitalize">{String(p.status)}</td>
                  <td className="px-4 py-3">
                    {p.status === "succeeded" ? (
                      <Button size="sm" variant="outline" onClick={() => void mutateAdminAd("/api/advertising/refund", "POST", { paymentId: p.id, reason: reasonInput || "Admin advertising refund" }, "Refund processed.")}>
                        Refund
                      </Button>
                    ) : (
                      <span className="text-[#6B7280]">{String(p.refund_reason ?? "—")}</span>
                    )}
                  </td>
                </tr>
              ))}
              {payments.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-[#6B7280]">No advertising transactions found.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* Traffic Anomalies */}
      {subTab === "anomalies" && (
        <div className="space-y-2.5 rounded-2xl border border-[#E2E5EB] bg-white p-5">
          <h3 className="font-heading text-base font-bold">Flagged Invalid &amp; Automated Traffic Anomalies</h3>
          {anomalies.length === 0 ? (
            <p className="text-xs text-[#6B7280]">No suspicious traffic anomalies flagged yet.</p>
          ) : (
            anomalies.map((an) => (
              <div key={String(an.id)} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ECEEF2] p-3 text-xs">
                <div>
                  <span className="font-semibold uppercase text-red-700">[{String(an.severity)}]</span>{" "}
                  <span className="font-semibold">{String(an.event_type)}</span> — {String(an.reason)}
                  <div className="text-[11px] text-[#6B7280]">UA: {String(an.user_agent ?? "n/a")} · {new Date(String(an.created_at)).toLocaleString()}</div>
                </div>
                <Button size="sm" variant="outline" onClick={() => void mutateAdminAd("/api/admin/advertising", "PATCH", { target: "anomaly", id: an.id, resolved: !an.resolved }, "Anomaly status toggled.")}>
                  {an.resolved ? "Reopen" : "Mark Resolved"}
                </Button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Complaints */}
      {subTab === "complaints" && (
        <div className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-5">
          <h3 className="font-heading text-base font-bold">Advertiser Complaints &amp; Disputes</h3>
          {complaints.length === 0 ? (
            <p className="text-xs text-[#6B7280]">No advertiser disputes submitted.</p>
          ) : (
            complaints.map((cmp) => (
              <div key={String(cmp.id)} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ECEEF2] p-3.5 text-xs">
                <div>
                  <div className="font-semibold text-[#111111]">[{String(cmp.category)}] {String(cmp.subject)} — <span className="uppercase text-[#315CF5]">{String(cmp.status)}</span></div>
                  <p className="mt-0.5 text-[#4B5563]">{String(cmp.details)}</p>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="primary" onClick={() => void mutateAdminAd("/api/admin/advertising", "PATCH", { target: "complaint", id: cmp.id, status: "resolved", resolutionNotes: reasonInput || "Resolved by Admin" }, "Complaint resolved.")}>Resolve</Button>
                  <Button size="sm" variant="outline" onClick={() => void mutateAdminAd("/api/admin/advertising", "PATCH", { target: "complaint", id: cmp.id, status: "dismissed", resolutionNotes: reasonInput || "Dismissed after review" }, "Complaint dismissed.")}>Dismiss</Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Privacy & Audit Logs */}
      {subTab === "privacy" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-5 text-xs">
            <div className="flex items-center gap-2"><ShieldAlert className="h-4 w-4 text-[#315CF5]" /><h3 className="font-heading text-base font-bold">Privacy, Consent &amp; Data Retention</h3></div>
            <div>
              <label className="mb-1 block font-medium">Telemetry Retention Window (Days)</label>
              <input type="number" min={30} max={1825} value={retentionDays} onChange={(e) => setRetentionDays(e.target.value)} className="h-9 w-full rounded-lg border border-[#E2E5EB] px-3" />
            </div>
            <div>
              <label className="mb-1 block font-medium">Moderation Review SLA (Hours)</label>
              <input type="number" min={1} value={slaHours} onChange={(e) => setSlaHours(e.target.value)} className="h-9 w-full rounded-lg border border-[#E2E5EB] px-3" />
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={requireConsent} onChange={(e) => setRequireConsent(e.target.checked)} />
              <span>Require Cookie/Tracking Consent Disclosure</span>
            </label>
            <Button size="sm" variant="primary" onClick={() => void mutateAdminAd("/api/admin/advertising", "PATCH", { target: "privacy_settings", retentionDays: Number(retentionDays), requireTrackingConsent: requireConsent, moderationSlaHours: Number(slaHours) }, "Advertising privacy settings saved.")}>
              Save Privacy Settings
            </Button>
          </div>

          <div className="space-y-2 rounded-2xl border border-[#E2E5EB] bg-white p-5 text-xs">
            <h3 className="font-heading text-base font-bold">Advertising Audit Logs ({auditLogs.length})</h3>
            {auditLogs.slice(0, 12).map((log) => (
              <div key={String(log.id)} className="flex justify-between border-b border-[#F3F4F6] py-1.5 last:border-none">
                <span className="font-medium text-[#111111]">{String(log.action)}</span>
                <span className="text-[#6B7280]">{new Date(String(log.created_at)).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
