"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Link2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { DashboardShell } from "@/components/DashboardShell";
import { Button } from "@/components/ui/Button";
import { GoldBadge, SampleVerifiedBadge } from "@/components/ui/Badge";
import { formatAdCurrency } from "@/lib/advertising/config";

interface NetworkItem {
  id: string;
  network_key: string;
  name: string;
  partnership_status: string;
  is_active: boolean;
  tracking_param_name: string;
  publisher_id: string | null;
  disclosure_text: string;
  webhook_secret_env_name: string | null;
  envCredentialsConfigured?: boolean;
  capabilities?: {
    webhooks?: boolean;
    postback?: boolean;
    conversionApi?: boolean;
    reportImport?: boolean;
  } | null;
  last_sync_at: string | null;
  last_error: string | null;
}

interface MerchantItem {
  id: string;
  network_id: string;
  name: string;
  domain: string;
  website_url?: string | null;
  country?: string;
  affiliate_account_id?: string | null;
  supported_currencies?: string[];
  commission_type?: string;
  default_commission_rate_bps: number | null;
  fixed_commission_cents?: number | null;
  integration_status?: string;
  external_merchant_id: string;
  is_approved: boolean;
  affiliate_networks?: { name?: string };
}

interface AffiliateProductRow {
  id: string;
  product_name: string;
  price_cents: number;
  currency: string;
  country_code?: string;
  affiliate_url: string;
  availability: string;
  is_approved: boolean;
  affiliate_merchants?: { name?: string };
  affiliate_networks?: { name?: string };
  affiliate_links?: {
    id: string;
    tracking_code: string;
    country_code?: string;
    is_active: boolean;
    expires_at: string | null;
    link_health_status?: string;
    http_status?: number | null;
  }[];
}

interface ConversionRow {
  id: string;
  external_transaction_id: string;
  tracking_code: string | null;
  order_amount_cents: number;
  commission_amount_cents: number;
  adjustment_delta_cents?: number;
  adjustment_reason?: string | null;
  currency: string;
  usd_equivalent_cents?: number | null;
  commission_status: string;
  source_method: string;
  reversal_reason: string | null;
  reported_at: string;
  affiliate_networks?: { name?: string };
  affiliate_merchants?: { name?: string };
}

interface AnalyticsPayload {
  summary: {
    totalClicks: number;
    validClicks?: number;
    reportedConversions: number;
    confirmedPurchases: number;
    conversionRatePercent: number;
    estimatedPendingCents?: number;
    confirmedEarningsCents?: number;
    pendingCommissionsCents: number;
    approvedCommissionsCents: number;
    rejectedCommissionsCents?: number;
    reversedCommissionsCents: number;
    netAffiliateEarningsCents: number;
  };
  byNetwork: {
    id: string;
    name: string;
    totalClicks: number;
    validClicks?: number;
    confirmedPurchases: number;
    conversionRatePercent: number;
    netAffiliateEarningsCents: number;
  }[];
  byMerchant: {
    id: string;
    name: string;
    domain: string;
    country?: string;
    totalClicks: number;
    confirmedPurchases: number;
    conversionRatePercent: number;
    netAffiliateEarningsCents: number;
  }[];
  byBrand?: {
    id: string;
    name: string;
    totalClicks: number;
    confirmedPurchases: number;
    netAffiliateEarningsCents: number;
  }[];
  byProduct?: {
    id: string;
    name: string;
    totalClicks: number;
    confirmedPurchases: number;
    netAffiliateEarningsCents: number;
  }[];
  byCountry?: {
    country: string;
    totalClicks: number;
    confirmedPurchases: number;
    netAffiliateEarningsCents: number;
  }[];
  conversions: ConversionRow[];
}

export default function AffiliateDashboardPage() {
  const { user, configured, loading: authLoading } = useAuth();
  const [tab, setTab] = useState("overview");
  const [range, setRange] = useState("30d");
  const [notice, setNotice] = useState<{ type: "info" | "error"; text: string } | null>(null);

  const [networks, setNetworks] = useState<NetworkItem[]>([]);
  const [merchants, setMerchants] = useState<MerchantItem[]>([]);
  const [products, setProducts] = useState<AffiliateProductRow[]>([]);
  const [logs, setLogs] = useState<
    {
      id: string;
      severity: string;
      event_type: string;
      message: string;
      resolved: boolean;
      created_at: string;
      affiliate_networks?: { name?: string };
    }[]
  >([]);

  const [analytics, setAnalytics] = useState<AnalyticsPayload>({
    summary: {
      totalClicks: 0,
      validClicks: 0,
      reportedConversions: 0,
      confirmedPurchases: 0,
      conversionRatePercent: 0,
      estimatedPendingCents: 0,
      confirmedEarningsCents: 0,
      pendingCommissionsCents: 0,
      approvedCommissionsCents: 0,
      rejectedCommissionsCents: 0,
      reversedCommissionsCents: 0,
      netAffiliateEarningsCents: 0,
    },
    byNetwork: [],
    byMerchant: [],
    byBrand: [],
    byProduct: [],
    byCountry: [],
    conversions: [],
  });

  const [pubDrafts, setPubDrafts] = useState<Record<string, string>>({});

  // Merchant form state
  const [merchNetId, setMerchNetId] = useState("");
  const [merchName, setMerchName] = useState("");
  const [merchDomain, setMerchDomain] = useState("");
  const [merchWebsite, setMerchWebsite] = useState("");
  const [merchCountry, setMerchCountry] = useState("Global");
  const [merchExtId, setMerchExtId] = useState("");
  const [merchAccId, setMerchAccId] = useState("");
  const [merchCurrencies, setMerchCurrencies] = useState("USD, EUR");
  const [merchCommType, setMerchCommType] = useState<"percentage" | "fixed">("percentage");
  const [merchCommVal, setMerchCommVal] = useState("5");

  // Affiliate Product & Link form state
  const [prodNetId, setProdNetId] = useState("");
  const [prodMerchId, setProdMerchId] = useState("");
  const [prodName, setProdName] = useState("");
  const [prodCat, setProdCat] = useState("Electronics");
  const [prodCountry, setProdCountry] = useState("Global");
  const [prodCampaignId, setProdCampaignId] = useState("");
  const [prodPrice, setProdPrice] = useState("");
  const [prodCurrency, setProdCurrency] = useState("USD");
  const [prodUrl, setProdUrl] = useState("");

  // Conversion report import & adjustment state
  const [importNetId, setImportNetId] = useState("");
  const [importJson, setImportJson] = useState(
    '[\n  {\n    "externalTransactionId": "TXN-1001",\n    "trackingCode": "AFF-...",\n    "orderAmountCents": 12000,\n    "commissionAmountCents": 600,\n    "currency": "USD",\n    "commissionStatus": "pending"\n  }\n]'
  );
  const [adjustDeltaDraft, setAdjustDeltaDraft] = useState<Record<string, string>>({});
  const [adjustReasonDraft, setAdjustReasonDraft] = useState("");

  // Privacy & retention state
  const [retentionDays, setRetentionDays] = useState("180");
  const [requireConsent, setRequireConsent] = useState(false);
  const [disclosureBanner, setDisclosureBanner] = useState("");

  const loadAll = useCallback(async () => {
    if (!configured || !user) return;
    const [netRes, prodRes, anaRes] = await Promise.all([
      fetch("/api/affiliate/networks"),
      fetch("/api/affiliate/products?admin=true"),
      fetch(`/api/affiliate/analytics?range=${range}`),
    ]);

    if (netRes.ok) {
      const nJson = await netRes.json();
      const nets = (nJson.networks ?? []) as NetworkItem[];
      setNetworks(nets);
      setMerchants(nJson.merchants ?? []);
      setLogs(nJson.integrationLogs ?? []);
      const pd: Record<string, string> = {};
      for (const n of nets) pd[n.network_key] = n.publisher_id ?? "";
      setPubDrafts(pd);
      if (nets.length > 0 && !merchNetId) {
        setMerchNetId(nets[0].id);
        setProdNetId(nets[0].id);
        setImportNetId(nets[0].id);
      }
      if ((nJson.merchants ?? []).length > 0 && !prodMerchId) {
        setProdMerchId(nJson.merchants[0].id);
      }
      if (nJson.privacySettings) {
        setRetentionDays(String(nJson.privacySettings.retention_days ?? 180));
        setRequireConsent(Boolean(nJson.privacySettings.require_tracking_consent));
        setDisclosureBanner(nJson.privacySettings.disclosure_banner_text ?? "");
      }
    } else {
      const err = await netRes.json().catch(() => ({}));
      setNotice({
        type: "error",
        text: err.error ?? "Administrator authorization required for Affiliate Console.",
      });
    }

    if (prodRes.ok) {
      const pJson = await prodRes.json();
      setProducts(pJson.products ?? []);
    }

    if (anaRes.ok) {
      setAnalytics(await anaRes.json());
    }
  }, [configured, user, range, merchNetId, prodMerchId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const mutate = async (url: string, method: string, body?: unknown) => {
    setNotice(null);
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice({ type: "error", text: json.error ?? "Action failed." });
      return false;
    }
    setNotice({ type: "info", text: "Affiliate commerce record updated." });
    await loadAll();
    return true;
  };

  const pendingNetworks = networks.filter(
    (n) => n.partnership_status !== "approved" || !n.is_active
  );

  return (
    <DashboardShell
      eyebrow="Partner Revenue & Attribution"
      title="Global Affiliate Commerce Console"
      subtitle="Manage Amazon Associates, CJ Affiliate, Awin, Impact, Rakuten Advertising & Cuelinks; validate outbound merchant links; and reconcile partner-reported commissions."
      statusBadge={<SampleVerifiedBadge label="Admin & Finance Enforced" />}
      tabs={[
        { id: "overview", label: "Analytics & Reports" },
        { id: "networks", label: "Networks & Merchants", badge: networks.length },
        { id: "products", label: "Products & Link Health", badge: products.length },
        { id: "conversions", label: "Conversions & Payouts", badge: analytics.conversions.length },
        { id: "logs", label: "Logs & Privacy", badge: logs.filter((l) => !l.resolved).length },
      ]}
      activeTab={tab}
      onTabChange={setTab}
    >
      {!authLoading && (!configured || !user) && (
        <div className="mb-6 rounded-2xl border border-[#C9A45C]/45 bg-[#FAF6EE] p-5 text-sm text-[#6B532B]">
          Sign in as an authorized administrator (Supabase configured) to manage affiliate integrations and commission reports.
        </div>
      )}

      {notice && (
        <div
          role="status"
          className={`mb-5 rounded-xl border px-4 py-3 text-xs font-medium ${
            notice.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {notice.text}
        </div>
      )}

      {pendingNetworks.length > 0 && (
        <div className="mb-6 rounded-2xl border border-[#C9A45C]/50 bg-[#FAF6EE] p-4 text-xs text-[#6B532B]">
          <strong className="font-semibold text-[#111111]">Partnership Readiness Notice:</strong>{" "}
          {pendingNetworks.map((n) => n.name).join(", ")} remain inactive until external approval &amp; credentials are verified. Pending commissions are marked Estimated; approved/paid commissions are Confirmed.
        </div>
      )}

      {/* 1. ANALYTICS & REPORTS */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-lg font-bold text-[#111111]">
              Affiliate Performance &amp; Attribution Telemetry
            </h2>
            <div className="flex gap-1.5">
              {(["7d", "30d", "90d", "all"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    range === r ? "bg-[#111111] text-white" : "border border-[#E2E5EB] bg-white text-[#6B7280]"
                  }`}
                >
                  {r === "all" ? "All Time" : r}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { l: "Total Clicks / Valid Clicks", v: `${analytics.summary.totalClicks.toLocaleString()} / ${(analytics.summary.validClicks ?? analytics.summary.totalClicks).toLocaleString()}` },
              { l: "Reported / Approved Conv", v: `${analytics.summary.reportedConversions.toLocaleString()} / ${analytics.summary.confirmedPurchases.toLocaleString()}` },
              { l: "Conversion Rate (Valid)", v: `${analytics.summary.conversionRatePercent.toFixed(2)}%` },
              { l: "Pending (Estimated)", v: formatAdCurrency(analytics.summary.estimatedPendingCents ?? analytics.summary.pendingCommissionsCents) },
              { l: "Confirmed Earnings", v: formatAdCurrency(analytics.summary.confirmedEarningsCents ?? analytics.summary.approvedCommissionsCents) },
              { l: "Rejected / Cancelled", v: formatAdCurrency(analytics.summary.rejectedCommissionsCents ?? 0) },
              { l: "Reversed Commissions", v: formatAdCurrency(analytics.summary.reversedCommissionsCents) },
              { l: "Net Confirmed Revenue", v: formatAdCurrency(analytics.summary.netAffiliateEarningsCents) },
            ].map((kpi) => (
              <div key={kpi.l} className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
                <p className="text-[11px] font-medium text-[#6B7280]">{kpi.l}</p>
                <p className="mt-1 font-heading text-xl font-bold text-[#111111]">{kpi.v}</p>
              </div>
            ))}
          </div>

          <div className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-5">
            <h3 className="font-heading text-base font-bold text-[#111111]">Export Partner CSV Reports</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { key: "clicks", label: "Affiliate Clicks CSV" },
                { key: "conversions", label: "All Conversions CSV" },
                { key: "purchases", label: "Confirmed Purchases CSV" },
                { key: "commissions", label: "Commissions & Adjustments CSV" },
                { key: "networks", label: "Revenue by Network CSV" },
                { key: "merchants", label: "Revenue by Merchant CSV" },
                { key: "brands", label: "Revenue by Brand CSV" },
                { key: "products", label: "Revenue by Product CSV" },
                { key: "countries", label: "Revenue by Country CSV" },
              ].map((rep) => (
                <a
                  key={rep.key}
                  href={`/api/affiliate/analytics?range=${range}&format=csv&report=${rep.key}`}
                  className="flex items-center justify-between rounded-xl border border-[#E2E5EB] bg-[#F5F6F8] p-3 text-xs font-semibold text-[#111111] hover:border-[#315CF5]"
                >
                  <span>{rep.label}</span>
                  <Download className="h-4 w-4 text-[#315CF5]" />
                </a>
              ))}
            </div>
          </div>

          {/* Merchant, Brand, Product & Country Revenue Tables */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
              <div className="border-b border-[#E2E5EB] px-4 py-3"><h3 className="font-heading text-sm font-bold">Revenue by Merchant</h3></div>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                    <th className="px-4 py-2.5">Merchant</th>
                    <th className="px-4 py-2.5">Clicks</th>
                    <th className="px-4 py-2.5">Conv %</th>
                    <th className="px-4 py-2.5">Confirmed</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.byMerchant.map((m) => (
                    <tr key={m.id} className="border-b border-[#ECEEF2] last:border-none">
                      <td className="px-4 py-2.5 font-semibold">{m.name} ({m.country ?? "Global"})</td>
                      <td className="px-4 py-2.5">{m.totalClicks}</td>
                      <td className="px-4 py-2.5">{m.conversionRatePercent.toFixed(2)}%</td>
                      <td className="px-4 py-2.5 font-semibold text-[#315CF5]">{formatAdCurrency(m.netAffiliateEarningsCents)}</td>
                    </tr>
                  ))}
                  {analytics.byMerchant.length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-6 text-center text-[#6B7280]">No merchants recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
              <div className="border-b border-[#E2E5EB] px-4 py-3"><h3 className="font-heading text-sm font-bold">Revenue by Country</h3></div>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                    <th className="px-4 py-2.5">Country</th>
                    <th className="px-4 py-2.5">Clicks</th>
                    <th className="px-4 py-2.5">Confirmed Conv</th>
                    <th className="px-4 py-2.5">Confirmed Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {(analytics.byCountry ?? []).map((ct) => (
                    <tr key={ct.country} className="border-b border-[#ECEEF2] last:border-none">
                      <td className="px-4 py-2.5 font-semibold">{ct.country}</td>
                      <td className="px-4 py-2.5">{ct.totalClicks}</td>
                      <td className="px-4 py-2.5">{ct.confirmedPurchases}</td>
                      <td className="px-4 py-2.5 font-semibold text-[#315CF5]">{formatAdCurrency(ct.netAffiliateEarningsCents)}</td>
                    </tr>
                  ))}
                  {(analytics.byCountry ?? []).length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-6 text-center text-[#6B7280]">No country attribution recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
              <div className="border-b border-[#E2E5EB] px-4 py-3"><h3 className="font-heading text-sm font-bold">Revenue by Brand</h3></div>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                    <th className="px-4 py-2.5">Brand</th>
                    <th className="px-4 py-2.5">Clicks</th>
                    <th className="px-4 py-2.5">Purchases</th>
                    <th className="px-4 py-2.5">Confirmed</th>
                  </tr>
                </thead>
                <tbody>
                  {(analytics.byBrand ?? []).map((b) => (
                    <tr key={b.id} className="border-b border-[#ECEEF2] last:border-none">
                      <td className="px-4 py-2.5 font-semibold">{b.name}</td>
                      <td className="px-4 py-2.5">{b.totalClicks}</td>
                      <td className="px-4 py-2.5">{b.confirmedPurchases}</td>
                      <td className="px-4 py-2.5 font-semibold">{formatAdCurrency(b.netAffiliateEarningsCents)}</td>
                    </tr>
                  ))}
                  {(analytics.byBrand ?? []).length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-6 text-center text-[#6B7280]">No brand attribution recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
              <div className="border-b border-[#E2E5EB] px-4 py-3"><h3 className="font-heading text-sm font-bold">Revenue by Product</h3></div>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                    <th className="px-4 py-2.5">Product</th>
                    <th className="px-4 py-2.5">Clicks</th>
                    <th className="px-4 py-2.5">Purchases</th>
                    <th className="px-4 py-2.5">Confirmed</th>
                  </tr>
                </thead>
                <tbody>
                  {(analytics.byProduct ?? []).map((pr) => (
                    <tr key={pr.id} className="border-b border-[#ECEEF2] last:border-none">
                      <td className="px-4 py-2.5 font-semibold">{pr.name}</td>
                      <td className="px-4 py-2.5">{pr.totalClicks}</td>
                      <td className="px-4 py-2.5">{pr.confirmedPurchases}</td>
                      <td className="px-4 py-2.5 font-semibold">{formatAdCurrency(pr.netAffiliateEarningsCents)}</td>
                    </tr>
                  ))}
                  {(analytics.byProduct ?? []).length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-6 text-center text-[#6B7280]">No product attribution recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. NETWORKS & MERCHANTS */}
      {tab === "networks" && (
        <div className="space-y-6">
          <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                  <th className="px-4 py-3">Affiliate Network</th>
                  <th className="px-4 py-3">Capabilities</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Publisher / Associate Tag ID</th>
                  <th className="px-4 py-3">Env Secrets</th>
                  <th className="px-4 py-3">Controls</th>
                </tr>
              </thead>
              <tbody>
                {networks.map((n) => (
                  <tr key={n.id} className="border-b border-[#ECEEF2] last:border-none">
                    <td className="px-4 py-3">
                      <div className="text-sm font-semibold text-[#111111]">{n.name}</div>
                      <div className="text-[#6B7280]">Param: ?{n.tracking_param_name}=...</div>
                    </td>
                    <td className="px-4 py-3 text-[11px]">
                      <div className="flex flex-wrap gap-1">
                        {n.capabilities?.webhooks && <span className="rounded bg-[#EEF2FF] px-1.5 py-0.5 text-[#315CF5]">Webhook</span>}
                        {n.capabilities?.postback && <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 text-emerald-700">Postback</span>}
                        {n.capabilities?.conversionApi && <span className="rounded bg-[#FAF6EE] px-1.5 py-0.5 text-[#9E7935]">API</span>}
                        <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[#374151]">CSV</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold capitalize">{n.partnership_status.replace("_", " ")}</span>
                      <div className="text-[#6B7280]">{n.is_active ? "Active ✓" : "Inactive"}</div>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        value={pubDrafts[n.network_key] ?? ""}
                        onChange={(e) => setPubDrafts((prev) => ({ ...prev, [n.network_key]: e.target.value }))}
                        placeholder="Associate / Publisher ID"
                        className="h-8 w-40 rounded border border-[#E2E5EB] px-2.5"
                      />
                    </td>
                    <td className="px-4 py-3">
                      {n.envCredentialsConfigured ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <AlertTriangle className="h-3.5 w-3.5" /> Missing Env Keys
                        </span>
                      )}
                    </td>
                    <td className="flex flex-wrap gap-1.5 px-4 py-3">
                      <Button size="sm" variant="outline" onClick={() => void mutate("/api/affiliate/networks", "PATCH", { networkKey: n.network_key, publisherId: pubDrafts[n.network_key] ?? "" })}>
                        Save ID
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void mutate("/api/affiliate/sync", "POST", { networkKey: n.network_key })}>
                        Check API
                      </Button>
                      {n.partnership_status !== "approved" ? (
                        <Button size="sm" variant="primary" onClick={() => void mutate("/api/affiliate/networks", "PATCH", { networkKey: n.network_key, partnershipStatus: "approved", isActive: true, publisherId: pubDrafts[n.network_key] ?? "" })}>
                          Approve &amp; Activate
                        </Button>
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => void mutate("/api/affiliate/networks", "PATCH", { networkKey: n.network_key, isActive: !n.is_active })}>
                          {n.is_active ? "Pause" : "Activate"}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-4 rounded-2xl border border-[#E2E5EB] bg-white p-5">
            <h3 className="font-heading text-base font-bold text-[#111111]">Add Participating Affiliate Merchant</h3>
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
              <select value={merchNetId} onChange={(e) => setMerchNetId(e.target.value)} className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-2.5">
                {networks.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
              </select>
              <input value={merchName} onChange={(e) => setMerchName(e.target.value)} placeholder="Merchant Name *" className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
              <input value={merchDomain} onChange={(e) => setMerchDomain(e.target.value)} placeholder="Domain (e.g. store.com) *" className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
              <input value={merchWebsite} onChange={(e) => setMerchWebsite(e.target.value)} placeholder="Website URL (https://...)" className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
              <input value={merchCountry} onChange={(e) => setMerchCountry(e.target.value)} placeholder="Country (e.g. Global, US, IN)" className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
              <input value={merchExtId} onChange={(e) => setMerchExtId(e.target.value)} placeholder="Network Merchant ID *" className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
              <input value={merchAccId} onChange={(e) => setMerchAccId(e.target.value)} placeholder="Affiliate Account Identifier" className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
              <input value={merchCurrencies} onChange={(e) => setMerchCurrencies(e.target.value)} placeholder="Currencies (USD, EUR, INR)" className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
              <div className="flex gap-2">
                <select value={merchCommType} onChange={(e) => setMerchCommType(e.target.value as "percentage" | "fixed")} className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-2">
                  <option value="percentage">% Rate</option>
                  <option value="fixed">Fixed ¢</option>
                </select>
                <input type="number" value={merchCommVal} onChange={(e) => setMerchCommVal(e.target.value)} placeholder="Rate / Cents" className="h-9 w-full rounded-lg border border-[#E2E5EB] px-2.5" />
              </div>
            </div>
            <Button
              size="sm"
              variant="primary"
              onClick={async () => {
                const ok = await mutate("/api/affiliate/networks", "POST", {
                  networkId: merchNetId,
                  name: merchName,
                  domain: merchDomain,
                  websiteUrl: merchWebsite || undefined,
                  country: merchCountry,
                  externalMerchantId: merchExtId,
                  affiliateAccountId: merchAccId || undefined,
                  supportedCurrencies: merchCurrencies.split(",").map((s) => s.trim()).filter(Boolean),
                  commissionType: merchCommType,
                  ...(merchCommType === "fixed"
                    ? { fixedCommissionCents: Number(merchCommVal) }
                    : { defaultCommissionRatePercent: Number(merchCommVal) }),
                  isApproved: true,
                });
                if (ok) {
                  setMerchName("");
                  setMerchDomain("");
                  setMerchWebsite("");
                  setMerchExtId("");
                }
              }}
            >
              Add Participating Merchant
            </Button>

            {merchants.length > 0 && (
              <div className="space-y-2 border-t border-[#ECEEF2] pt-3 text-xs">
                {merchants.map((m) => (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>{m.name}</strong> ({m.domain} · {m.country ?? "Global"}) · {m.affiliate_networks?.name} ·{" "}
                      {m.commission_type === "fixed"
                        ? `Fixed ${formatAdCurrency(m.fixed_commission_cents ?? 0)}`
                        : `${((m.default_commission_rate_bps ?? 0) / 100).toFixed(1)}%`}{" "}
                      · Currencies: {(m.supported_currencies ?? ["USD"]).join("/")}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[#315CF5]">{m.is_approved ? "Approved" : "Pending"} ({m.integration_status ?? "connected"})</span>
                      <Button size="sm" variant="outline" onClick={() => void mutate("/api/affiliate/networks", "PATCH", { target: "merchant", merchantId: m.id, isApproved: !m.is_approved })}>
                        {m.is_approved ? "Pause" : "Approve"}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. PRODUCTS & LINK HEALTH */}
      {tab === "products" && (
        <div className="space-y-6">
          <div className="space-y-4 rounded-2xl border border-[#E2E5EB] bg-white p-5">
            <h3 className="font-heading text-base font-bold">
              Map Product to Merchant &amp; Generate Tracked Country Link
            </h3>
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
              <select value={prodNetId} onChange={(e) => setProdNetId(e.target.value)} className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-2.5">
                {networks.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
              </select>
              <select value={prodMerchId} onChange={(e) => setProdMerchId(e.target.value)} className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-2.5">
                {merchants.length === 0 && <option value="">Add a merchant first</option>}
                {merchants.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.country ?? "Global"})</option>)}
              </select>
              <input value={prodCat} onChange={(e) => setProdCat(e.target.value)} placeholder="Category" className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
              <input value={prodName} onChange={(e) => setProdName(e.target.value)} placeholder="Product Name *" className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
              <input value={prodCountry} onChange={(e) => setProdCountry(e.target.value)} placeholder="Country Code (Global, US, IN)" className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
              <input value={prodCampaignId} onChange={(e) => setProdCampaignId(e.target.value)} placeholder="Campaign Identifier (Optional)" className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
              <input type="number" value={prodPrice} onChange={(e) => setProdPrice(e.target.value)} placeholder="Price *" className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
              <input value={prodCurrency} onChange={(e) => setProdCurrency(e.target.value)} placeholder="Currency (USD, INR, EUR)" className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
              <input type="url" value={prodUrl} onChange={(e) => setProdUrl(e.target.value)} placeholder="Merchant Destination URL (https://...) *" className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
            </div>
            <Button
              size="sm"
              variant="primary"
              onClick={async () => {
                const ok = await mutate("/api/affiliate/products", "POST", {
                  networkId: prodNetId,
                  merchantId: prodMerchId,
                  categoryName: prodCat,
                  productName: prodName,
                  countryCode: prodCountry,
                  campaignId: prodCampaignId || undefined,
                  price: Number(prodPrice),
                  currency: prodCurrency || "USD",
                  affiliateUrl: prodUrl,
                  isApproved: true,
                });
                if (ok) {
                  setProdName("");
                  setProdPrice("");
                  setProdUrl("");
                }
              }}
            >
              <Link2 className="mr-1.5 h-3.5 w-3.5" />
              Save Product &amp; Generate Tracked Link
            </Button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                  <th className="px-4 py-3">Product &amp; Country</th>
                  <th className="px-4 py-3">Merchant / Network</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Tracked Redirect</th>
                  <th className="px-4 py-3">Link Health</th>
                  <th className="px-4 py-3">Controls</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const link = p.affiliate_links?.[0];
                  return (
                    <tr key={p.id} className="border-b border-[#ECEEF2] last:border-none">
                      <td className="px-4 py-3">
                        <div className="font-semibold">{p.product_name}</div>
                        <div className="text-[#6B7280]">{p.country_code ?? "Global"}</div>
                      </td>
                      <td className="px-4 py-3 text-[#6B7280]">
                        {p.affiliate_merchants?.name} ({p.affiliate_networks?.name})
                      </td>
                      <td className="px-4 py-3">{formatAdCurrency(p.price_cents, p.currency)}</td>
                      <td className="px-4 py-3 font-mono">
                        {link?.tracking_code ? (
                          <a href={`/r/${link.tracking_code}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#315CF5] hover:underline">
                            /r/{link.tracking_code}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          link?.link_health_status === "healthy"
                            ? "bg-emerald-100 text-emerald-800"
                            : link?.link_health_status === "broken"
                            ? "bg-red-100 text-red-700"
                            : "bg-slate-100 text-slate-600"
                        }`}>
                          {link?.link_health_status ?? "unchecked"} {link?.http_status ? `(${link.http_status})` : ""}
                        </span>
                      </td>
                      <td className="flex flex-wrap gap-1.5 px-4 py-3">
                        {link?.id && (
                          <Button size="sm" variant="outline" onClick={() => void mutate("/api/affiliate/links", "PATCH", { id: link.id, action: "check_health" })}>
                            <Activity className="mr-1 h-3 w-3" />
                            Check Link
                          </Button>
                        )}
                        <Button size="sm" variant={p.is_approved ? "secondary" : "primary"} onClick={() => void mutate("/api/affiliate/products", "PATCH", { id: p.id, isApproved: !p.is_approved })}>
                          {p.is_approved ? "Disable" : "Approve"}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
                {products.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-[#6B7280]">No affiliate product records yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. CONVERSIONS, ADJUSTMENTS & IMPORT */}
      {tab === "conversions" && (
        <div className="space-y-6">
          <div className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-5">
            <h3 className="font-heading text-base font-bold">Import Network Commission Report (JSON)</h3>
            <p className="text-xs text-[#6B7280]">
              Import partner-reported conversions (`pending`, `approved`, `rejected`, `cancelled`, `reversed`, `adjusted`, `paid`) with FX rate support. Duplicate transactions deduplicate automatically.
            </p>
            <div className="flex flex-wrap gap-3">
              <select value={importNetId} onChange={(e) => setImportNetId(e.target.value)} className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-3 text-xs">
                {networks.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
              </select>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  try {
                    const rows = JSON.parse(importJson);
                    void mutate("/api/affiliate/conversions/import", "POST", { networkId: importNetId, rows });
                  } catch {
                    setNotice({ type: "error", text: "Invalid JSON syntax for report import." });
                  }
                }}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Import Report Rows
              </Button>
              <input value={adjustReasonDraft} onChange={(e) => setAdjustReasonDraft(e.target.value)} placeholder="Adjustment / reversal reason..." className="h-9 flex-1 rounded-lg border border-[#E2E5EB] px-3 text-xs" />
            </div>
            <textarea rows={5} value={importJson} onChange={(e) => setImportJson(e.target.value)} className="w-full rounded-xl border border-[#E2E5EB] p-3 font-mono text-xs" />
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                  <th className="px-4 py-3">Transaction / Source</th>
                  <th className="px-4 py-3">Network</th>
                  <th className="px-4 py-3">Order &amp; Commission</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Commission Controls &amp; Adjustments</th>
                </tr>
              </thead>
              <tbody>
                {analytics.conversions.map((c) => {
                  const delta = adjustDeltaDraft[c.id] ?? String(c.adjustment_delta_cents ?? 0);
                  return (
                    <tr key={c.id} className="border-b border-[#ECEEF2] last:border-none">
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold">{c.external_transaction_id}</div>
                        <div className="text-[11px] text-[#6B7280]">{c.source_method}</div>
                      </td>
                      <td className="px-4 py-3">{c.affiliate_networks?.name ?? "—"}</td>
                      <td className="px-4 py-3">
                        {formatAdCurrency(c.order_amount_cents, c.currency)} →{" "}
                        <strong className="text-[#315CF5]">{formatAdCurrency(c.commission_amount_cents + (c.adjustment_delta_cents ?? 0), c.currency)}</strong>
                        {c.currency !== "USD" && c.usd_equivalent_cents !== null && c.usd_equivalent_cents !== undefined && (
                          <div className="text-[10px] text-[#6B7280]">≈ {formatAdCurrency(c.usd_equivalent_cents, "USD")}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold capitalize">{c.commission_status}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {c.commission_status === "pending" && (
                            <Button size="sm" variant="primary" onClick={() => void mutate("/api/affiliate/conversions/import", "PATCH", { conversionId: c.id, commissionStatus: "approved" })}>
                              Approve
                            </Button>
                          )}
                          {["approved", "adjusted"].includes(c.commission_status) && (
                            <Button size="sm" variant="secondary" onClick={() => void mutate("/api/affiliate/conversions/import", "PATCH", { conversionId: c.id, commissionStatus: "paid" })}>
                              Mark Paid
                            </Button>
                          )}
                          {["pending", "approved", "adjusted"].includes(c.commission_status) && (
                            <>
                              <Button size="sm" variant="outline" onClick={() => void mutate("/api/affiliate/conversions/import", "PATCH", { conversionId: c.id, commissionStatus: "reversed", reason: adjustReasonDraft || "Merchant cancellation / reversal" })}>
                                Reverse
                              </Button>
                              <input type="number" value={delta} onChange={(e) => setAdjustDeltaDraft((prev) => ({ ...prev, [c.id]: e.target.value }))} title="Adjustment delta cents" className="h-7 w-16 rounded border border-[#E2E5EB] px-1.5" />
                              <Button size="sm" variant="outline" onClick={() => void mutate("/api/affiliate/conversions/import", "PATCH", { conversionId: c.id, commissionStatus: "adjusted", adjustmentDeltaCents: Number(delta), reason: adjustReasonDraft || "Partner commission adjustment" })}>
                                Adjust ¢
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {analytics.conversions.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-[#6B7280]">No network conversions reported yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. INTEGRATION LOGS & PRIVACY CONTROLS */}
      {tab === "logs" && (
        <div className="space-y-6">
          <div className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-5 text-xs">
            <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[#315CF5]" /><h3 className="font-heading text-base font-bold">Affiliate Privacy, Opt-Out &amp; Retention Settings</h3></div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium">Click &amp; Session Retention Window (Days)</label>
                <input type="number" min={30} max={1825} value={retentionDays} onChange={(e) => setRetentionDays(e.target.value)} className="h-9 w-full rounded-lg border border-[#E2E5EB] px-3" />
              </div>
              <label className="flex items-center gap-2 pt-5">
                <input type="checkbox" checked={requireConsent} onChange={(e) => setRequireConsent(e.target.checked)} />
                <span>Require explicit tracking consent where applicable</span>
              </label>
            </div>
            <div>
              <label className="mb-1 block font-medium">Disclosure Banner Notice</label>
              <input value={disclosureBanner} onChange={(e) => setDisclosureBanner(e.target.value)} className="h-9 w-full rounded-lg border border-[#E2E5EB] px-3" />
            </div>
            <Button size="sm" variant="primary" onClick={() => void mutate("/api/affiliate/networks", "PATCH", { target: "privacy", retentionDays: Number(retentionDays), requireTrackingConsent: requireConsent, disclosureBannerText: disclosureBanner })}>
              Save Privacy Controls
            </Button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Network</th>
                  <th className="px-4 py-3">Severity / Event</th>
                  <th className="px-4 py-3">Message</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id} className="border-b border-[#ECEEF2] last:border-none">
                    <td className="px-4 py-3 text-[#6B7280]">{new Date(l.created_at).toLocaleString("en-US")}</td>
                    <td className="px-4 py-3 font-semibold">{l.affiliate_networks?.name ?? "System"}</td>
                    <td className="px-4 py-3">{l.severity} · {l.event_type}</td>
                    <td className="px-4 py-3">{l.message}</td>
                    <td className="px-4 py-3">
                      {!l.resolved ? (
                        <Button size="sm" variant="outline" onClick={() => void mutate("/api/affiliate/networks", "PATCH", { target: "resolve_log", logId: l.id })}>
                          Resolve
                        </Button>
                      ) : (
                        <GoldBadge>Resolved</GoldBadge>
                      )}
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-[#6B7280]">No integration errors recorded.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
