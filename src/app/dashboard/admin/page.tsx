"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { DashboardShell } from "@/components/DashboardShell";
import { Button, LinkButton } from "@/components/ui/Button";
import { SampleVerifiedBadge, SponsoredBadge } from "@/components/ui/Badge";
import {
  ALLOWED_AD_CURRENCIES,
  DEFAULT_AD_PRICING,
  formatAdCurrency,
  FORMAT_LABELS,
  type AdFormatKey,
  type AdPricingConfig,
} from "@/lib/advertising/config";
import {
  DEFAULT_SUBSCRIPTION_PLANS,
  type SubscriptionPlanConfig,
} from "@/lib/payments/providerRouter";

interface AdminOverviewData {
  pendingBrands: { id: string; name: string; country: string; official_url: string }[];
  pendingVerifications: { id: string; business_registration_number: string; official_domain: string; brands?: { name?: string } }[];
  pendingProducts: { id: string; title: string; price_cents: number; currency?: string; brands?: { name?: string } }[];
  pendingAds: { id: string; campaign_id: string; headline: string; placement: string; target_url?: string; brands?: { name?: string } }[];
  campaigns?: {
    id: string;
    name: string;
    format_key: AdFormatKey;
    budget_cents: number;
    currency: string;
    campaign_status: string;
    approval_status: string;
    payment_status: string;
    rejection_reason?: string | null;
    brands?: { name?: string };
    metrics?: { impressions: number; clicks: number; ctrPercent: number };
  }[];
  pricingConfigs?: AdPricingConfig[];
  advertisingRevenueCents?: number;
  refundedRevenueCents?: number;
  users: { id: string; email: string; full_name: string; role: string }[];
  payments: {
    id: string;
    amount_cents: number;
    refunded_amount_cents?: number;
    currency: string;
    payment_type: string;
    status: string;
    provider?: string;
    invoice_number?: string | null;
    profiles?: { email?: string } | null;
    campaigns?: { name?: string } | null;
  }[];
}

interface FinancialsData {
  period: string;
  metrics: {
    totalRevenueCents: number;
    subscriptionRevenueCents: number;
    advertisingRevenueCents: number;
    affiliateRevenueCents: number;
    refundedTotalCents: number;
    activeSubscriptionsCount: number;
    successfulPaymentsCount: number;
    failedPaymentsCount: number;
    pendingTransactionsCount: number;
    refundsCount: number;
  };
  transactions: AdminOverviewData["payments"];
  subscriptions: {
    id: string;
    brand_id: string;
    plan: string;
    status: string;
    billing_cycle: string;
    provider: string;
    current_period_end: string | null;
    brands?: { name?: string } | null;
  }[];
  plans: SubscriptionPlanConfig[];
  taxSettings: {
    business_name: string;
    business_address: string;
    tax_id_label: string;
    tax_id_value: string;
    tax_name: string;
    default_tax_rate_bps: number;
  } | null;
}

export default function AdminDashboardPage() {
  const { user, configured } = useAuth();
  const [tab, setTab] = useState("brands");
  const [finPeriod, setFinPeriod] = useState("monthly");
  const [data, setData] = useState<AdminOverviewData>({
    pendingBrands: [],
    pendingVerifications: [],
    pendingProducts: [],
    pendingAds: [],
    campaigns: [],
    pricingConfigs: DEFAULT_AD_PRICING,
    advertisingRevenueCents: 0,
    refundedRevenueCents: 0,
    users: [],
    payments: [],
  });
  const [financials, setFinancials] = useState<FinancialsData>({
    period: "monthly",
    metrics: {
      totalRevenueCents: 0,
      subscriptionRevenueCents: 0,
      advertisingRevenueCents: 0,
      affiliateRevenueCents: 0,
      refundedTotalCents: 0,
      activeSubscriptionsCount: 0,
      successfulPaymentsCount: 0,
      failedPaymentsCount: 0,
      pendingTransactionsCount: 0,
      refundsCount: 0,
    },
    transactions: [],
    subscriptions: [],
    plans: DEFAULT_SUBSCRIPTION_PLANS,
    taxSettings: null,
  });

  const [notice, setNotice] = useState("");
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({});
  const [priceDrafts, setPriceDrafts] = useState<
    Record<string, { dollars: string; currency: string; placement: string; active: boolean }>
  >({});
  const [planDrafts, setPlanDrafts] = useState<
    Record<string, { monthlyDollars: string; annualDollars: string; productLimit: string }>
  >({});
  const [taxDraft, setTaxDraft] = useState({
    businessName: "BRANDORA Global Inc.",
    taxName: "Tax",
    defaultTaxRatePercent: "0",
    taxIdValue: "",
  });

  const loadOverview = useCallback(async () => {
    if (!configured || !user) return;
    const [ovRes, finRes] = await Promise.all([
      fetch("/api/admin/overview"),
      fetch(`/api/admin/financials?period=${encodeURIComponent(finPeriod)}`),
    ]);
    if (!ovRes.ok) {
      const err = await ovRes.json().catch(() => ({}));
      setNotice(err.error ?? "Administrator role required to view admin records.");
      return;
    }
    const json = (await ovRes.json()) as AdminOverviewData;
    setData(json);
    if (json.pricingConfigs) {
      const drafts: Record<
        string,
        { dollars: string; currency: string; placement: string; active: boolean }
      > = {};
      for (const cfg of json.pricingConfigs) {
        drafts[cfg.format_key] = {
          dollars: String(Math.round(cfg.base_price_cents / 100)),
          currency: cfg.currency,
          placement: cfg.placement,
          active: cfg.is_active,
        };
      }
      setPriceDrafts(drafts);
    }

    if (finRes.ok) {
      const fJson = (await finRes.json()) as FinancialsData;
      setFinancials(fJson);
      const pDrafts: Record<
        string,
        { monthlyDollars: string; annualDollars: string; productLimit: string }
      > = {};
      for (const pl of fJson.plans ?? []) {
        pDrafts[pl.plan_key] = {
          monthlyDollars: String(Math.round(pl.monthly_price_cents / 100)),
          annualDollars: String(Math.round(pl.annual_price_cents / 100)),
          productLimit: String(pl.product_limit),
        };
      }
      setPlanDrafts(pDrafts);
      if (fJson.taxSettings) {
        setTaxDraft({
          businessName: fJson.taxSettings.business_name,
          taxName: fJson.taxSettings.tax_name,
          defaultTaxRatePercent: String(
            (fJson.taxSettings.default_tax_rate_bps ?? 0) / 100
          ),
          taxIdValue: fJson.taxSettings.tax_id_value ?? "",
        });
      }
    }
    setNotice("");
  }, [configured, user, finPeriod]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleDecision = async (
    entityType: "brand" | "verification" | "product" | "advertisement" | "campaign",
    id: string,
    decision: "under_review" | "approved" | "rejected" | "suspended" | "paused"
  ) => {
    const reason =
      rejectionReasons[id]?.trim() ||
      (decision === "rejected" ? "Policy violation detected by moderation" : undefined);
    const res = await fetch("/api/admin/approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entityType, id, decision, reason }),
    });
    const json = await res.json();
    if (!res.ok) {
      setNotice(json.error ?? "Approval action failed.");
      return;
    }
    setNotice(`${entityType} ${decision}.`);
    await loadOverview();
  };

  const savePricingConfig = async (formatKey: AdFormatKey) => {
    const draft = priceDrafts[formatKey];
    if (!draft) return;
    const res = await fetch("/api/advertising/pricing", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        formatKey,
        basePriceDollars: Number(draft.dollars),
        currency: draft.currency,
        placement: draft.placement,
        isActive: draft.active,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setNotice(json.error ?? "Failed to update pricing config.");
      return;
    }
    setNotice(`Updated pricing for ${FORMAT_LABELS[formatKey]}.`);
    await loadOverview();
  };

  const saveSubPlan = async (planKey: "free" | "pro" | "business") => {
    const d = planDrafts[planKey];
    if (!d) return;
    const res = await fetch("/api/subscriptions/plans", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        planKey,
        monthlyPriceDollars: Number(d.monthlyDollars),
        annualPriceDollars: Number(d.annualDollars),
        productLimit: Number(d.productLimit),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setNotice(json.error ?? "Failed to update subscription plan.");
      return;
    }
    setNotice(`Updated ${planKey.toUpperCase()} subscription plan pricing.`);
    await loadOverview();
  };

  const saveTaxSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/subscriptions/plans", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target: "tax",
        businessName: taxDraft.businessName,
        taxName: taxDraft.taxName,
        defaultTaxRatePercent: Number(taxDraft.defaultTaxRatePercent),
        taxIdValue: taxDraft.taxIdValue,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setNotice(json.error ?? "Tax update failed.");
      return;
    }
    setNotice("Updated configurable invoice tax settings.");
    await loadOverview();
  };

  const updateSubStatus = async (brandId: string, status: string) => {
    const res = await fetch("/api/brand/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brandId, action: "admin_status", status }),
    });
    const json = await res.json();
    if (!res.ok) {
      setNotice(json.error ?? "Failed to update subscription status.");
      return;
    }
    setNotice(`Subscription status updated to ${status}.`);
    await loadOverview();
  };

  const handleRefund = async (paymentId: string) => {
    const res = await fetch("/api/payments/refund", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paymentId,
        reason: "Administrator approved transaction refund",
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setNotice(json.error ?? "Refund failed.");
      return;
    }
    setNotice("Payment refunded via provider and audit log updated.");
    await loadOverview();
  };

  const campaignsList = data.campaigns ?? [];
  const totalImpressions = campaignsList.reduce(
    (s, c) => s + (c.metrics?.impressions ?? 0),
    0
  );
  const totalClicks = campaignsList.reduce(
    (s, c) => s + (c.metrics?.clicks ?? 0),
    0
  );

  return (
    <DashboardShell
      eyebrow="Platform Governance & Finance"
      title="Admin Dashboard"
      subtitle="Server-verified governance across brand approvals, advertising moderation, SaaS subscription pricing, tax settings, and multi-provider refunds."
      statusBadge={<SampleVerifiedBadge label="Admin Role Enforced" />}
      tabs={[
        { id: "brands", label: "Brand Approvals", badge: data.pendingBrands.length },
        { id: "verifications", label: "Verifications", badge: data.pendingVerifications.length },
        { id: "products", label: "Products", badge: data.pendingProducts.length },
        { id: "campaigns", label: "Campaigns & Ads", badge: campaignsList.length },
        { id: "financials", label: "Financials & Plans" },
        { id: "pricing", label: "Ad Pricing & Slots" },
        { id: "revenue", label: "Ad Reports" },
        { id: "users", label: "Users", badge: data.users.length },
        { id: "payments", label: "Transactions", badge: data.payments.length },
      ]}
      activeTab={tab}
      onTabChange={setTab}
    >
      {notice && (
        <div className="mb-5 rounded-xl border border-[#C9A45C]/40 bg-[#FAF6EE] px-4 py-3 text-xs text-[#6B532B]">
          {notice}
        </div>
      )}

      {tab === "brands" && (
        <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="px-4 py-3">Brand</th>
                <th className="px-4 py-3">Country</th>
                <th className="px-4 py-3">Official URL</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.pendingBrands.length > 0 ? (
                data.pendingBrands.map((b) => (
                  <tr key={b.id} className="border-b border-[#ECEEF2] last:border-none">
                    <td className="px-4 py-3 font-semibold">{b.name}</td>
                    <td className="px-4 py-3 text-[#6B7280]">{b.country}</td>
                    <td className="px-4 py-3 text-[#6B7280]">{b.official_url}</td>
                    <td className="flex flex-wrap gap-2 px-4 py-3">
                      <Button size="sm" variant="secondary" onClick={() => handleDecision("brand", b.id, "under_review")}>Under Review</Button>
                      <Button size="sm" variant="primary" onClick={() => handleDecision("brand", b.id, "approved")}>Approve</Button>
                      <Button size="sm" variant="outline" onClick={() => handleDecision("brand", b.id, "rejected")}>Reject</Button>
                      <Button size="sm" variant="outline" onClick={() => handleDecision("brand", b.id, "suspended")}>Suspend</Button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-[#6B7280]">No pending brand approvals.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "verifications" && (
        <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="px-4 py-3">Brand</th>
                <th className="px-4 py-3">Reg. Number</th>
                <th className="px-4 py-3">Domain</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.pendingVerifications.length > 0 ? (
                data.pendingVerifications.map((v) => (
                  <tr key={v.id} className="border-b border-[#ECEEF2] last:border-none">
                    <td className="px-4 py-3 font-semibold">{v.brands?.name ?? "Brand"}</td>
                    <td className="px-4 py-3 text-[#6B7280]">{v.business_registration_number}</td>
                    <td className="px-4 py-3 text-[#6B7280]">{v.official_domain}</td>
                    <td className="flex gap-2 px-4 py-3">
                      <Button size="sm" variant="primary" onClick={() => handleDecision("verification", v.id, "approved")}>Verify</Button>
                      <Button size="sm" variant="outline" onClick={() => handleDecision("verification", v.id, "rejected")}>Reject</Button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-[#6B7280]">No pending verification requests.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "products" && (
        <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Brand</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.pendingProducts.length > 0 ? (
                data.pendingProducts.map((p) => (
                  <tr key={p.id} className="border-b border-[#ECEEF2] last:border-none">
                    <td className="px-4 py-3 font-semibold">{p.title}</td>
                    <td className="px-4 py-3 text-[#6B7280]">{p.brands?.name ?? ""}</td>
                    <td className="px-4 py-3">{formatAdCurrency(p.price_cents, p.currency ?? "USD")}</td>
                    <td className="flex gap-2 px-4 py-3">
                      <Button size="sm" variant="primary" onClick={() => handleDecision("product", p.id, "approved")}>Publish</Button>
                      <Button size="sm" variant="outline" onClick={() => handleDecision("product", p.id, "rejected")}>Reject</Button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-[#6B7280]">No pending products.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "campaigns" && (
        <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Format &amp; Spend</th>
                <th className="px-4 py-3">Payment &amp; Status</th>
                <th className="px-4 py-3">Policy Reason (for Reject)</th>
                <th className="px-4 py-3">Moderation</th>
              </tr>
            </thead>
            <tbody>
              {campaignsList.length > 0 ? (
                campaignsList.map((c) => (
                  <tr key={c.id} className="border-b border-[#ECEEF2] last:border-none">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <SponsoredBadge />
                        <span className="font-semibold text-[#111111]">{c.name}</span>
                      </div>
                      <div className="text-xs text-[#6B7280]">{c.brands?.name ?? "Brand"}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div>{FORMAT_LABELS[c.format_key] ?? c.format_key}</div>
                      <div className="font-semibold text-[#111111]">
                        {formatAdCurrency(c.budget_cents, c.currency)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-semibold capitalize">{c.campaign_status.replace("_", " ")}</div>
                      <div className="text-[#6B7280]">Pay: {c.payment_status} · Mod: {c.approval_status}</div>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="text"
                        value={rejectionReasons[c.id] ?? ""}
                        onChange={(e) =>
                          setRejectionReasons((prev) => ({
                            ...prev,
                            [c.id]: e.target.value,
                          }))
                        }
                        placeholder="e.g. Misleading claim or broken URL"
                        className="h-8 w-48 rounded-lg border border-[#E2E5EB] px-2.5 text-xs"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => handleDecision("campaign", c.id, "under_review")}>Review</Button>
                        <Button size="sm" variant="primary" onClick={() => handleDecision("campaign", c.id, "approved")}>Approve</Button>
                        <Button size="sm" variant="outline" onClick={() => handleDecision("campaign", c.id, "paused")}>Pause</Button>
                        <Button size="sm" variant="outline" onClick={() => handleDecision("campaign", c.id, "rejected")}>Reject</Button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-[#6B7280]">No campaigns submitted yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* FINANCIAL DASHBOARD, PLANS & TAX */}
      {tab === "financials" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-lg font-bold text-[#111111]">
              Revenue &amp; Subscription Telemetry
            </h2>
            <div className="flex gap-2">
              {(["daily", "weekly", "monthly", "yearly", "all"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setFinPeriod(p)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
                    finPeriod === p
                      ? "bg-[#111111] text-white"
                      : "border border-[#E2E5EB] bg-white text-[#6B7280]"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: "Total Revenue", val: formatAdCurrency(financials.metrics.totalRevenueCents) },
              { label: "Subscription Revenue", val: formatAdCurrency(financials.metrics.subscriptionRevenueCents) },
              { label: "Advertising Revenue", val: formatAdCurrency(financials.metrics.advertisingRevenueCents) },
              { label: "Affiliate Revenue", val: formatAdCurrency(financials.metrics.affiliateRevenueCents) },
              { label: "Refunds", val: `${financials.metrics.refundsCount} (${formatAdCurrency(financials.metrics.refundedTotalCents)})` },
              { label: "Active Subscriptions", val: String(financials.metrics.activeSubscriptionsCount) },
              { label: "Successful Payments", val: String(financials.metrics.successfulPaymentsCount) },
              { label: "Failed Payments", val: String(financials.metrics.failedPaymentsCount) },
              { label: "Pending Transactions", val: String(financials.metrics.pendingTransactionsCount) },
            ].map((card) => (
              <div key={card.label} className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
                <p className="text-[11px] font-medium text-[#6B7280]">{card.label}</p>
                <p className="mt-1 font-heading text-xl font-bold text-[#111111]">{card.val}</p>
              </div>
            ))}
          </div>

          {/* Configurable Subscription Plan Pricing */}
          <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
            <div className="border-b border-[#E2E5EB] px-5 py-3.5">
              <h3 className="font-heading text-base font-bold text-[#111111]">
                Configurable Subscription Plan Pricing (Free \$0 · Pro \$50 · Business \$100)
              </h3>
            </div>
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Monthly ($)</th>
                  <th className="px-4 py-3">Annual ($)</th>
                  <th className="px-4 py-3">Product Limit</th>
                  <th className="px-4 py-3">Save</th>
                </tr>
              </thead>
              <tbody>
                {financials.plans.map((pl) => {
                  const draft = planDrafts[pl.plan_key] ?? {
                    monthlyDollars: String(Math.round(pl.monthly_price_cents / 100)),
                    annualDollars: String(Math.round(pl.annual_price_cents / 100)),
                    productLimit: String(pl.product_limit),
                  };
                  return (
                    <tr key={pl.plan_key} className="border-b border-[#ECEEF2] last:border-none">
                      <td className="px-4 py-3 font-semibold">{pl.name}</td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min="0"
                          value={draft.monthlyDollars}
                          onChange={(e) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [pl.plan_key]: { ...draft, monthlyDollars: e.target.value },
                            }))
                          }
                          className="h-9 w-24 rounded-lg border border-[#E2E5EB] px-2.5 text-sm"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min="0"
                          value={draft.annualDollars}
                          onChange={(e) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [pl.plan_key]: { ...draft, annualDollars: e.target.value },
                            }))
                          }
                          className="h-9 w-24 rounded-lg border border-[#E2E5EB] px-2.5 text-sm"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min="1"
                          value={draft.productLimit}
                          onChange={(e) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [pl.plan_key]: { ...draft, productLimit: e.target.value },
                            }))
                          }
                          className="h-9 w-24 rounded-lg border border-[#E2E5EB] px-2.5 text-sm"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <Button size="sm" variant="primary" onClick={() => saveSubPlan(pl.plan_key)}>
                          Save
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Configurable Tax & Invoice Settings */}
          <form onSubmit={saveTaxSettings} className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-4">
            <h3 className="font-heading text-base font-bold text-[#111111]">
              Configurable Tax &amp; Invoice Settings
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium">Business Legal Name</label>
                <input
                  value={taxDraft.businessName}
                  onChange={(e) => setTaxDraft({ ...taxDraft, businessName: e.target.value })}
                  className="h-9 w-full rounded-lg border border-[#E2E5EB] px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Tax Label (e.g. GST / VAT)</label>
                <input
                  value={taxDraft.taxName}
                  onChange={(e) => setTaxDraft({ ...taxDraft, taxName: e.target.value })}
                  className="h-9 w-full rounded-lg border border-[#E2E5EB] px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Default Tax Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="50"
                  value={taxDraft.defaultTaxRatePercent}
                  onChange={(e) => setTaxDraft({ ...taxDraft, defaultTaxRatePercent: e.target.value })}
                  className="h-9 w-full rounded-lg border border-[#E2E5EB] px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Tax Registration ID</label>
                <input
                  value={taxDraft.taxIdValue}
                  onChange={(e) => setTaxDraft({ ...taxDraft, taxIdValue: e.target.value })}
                  placeholder="Optional VAT/GST ID"
                  className="h-9 w-full rounded-lg border border-[#E2E5EB] px-3 text-xs"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-[#6B7280]">
                Obtain qualified tax guidance before enabling tax collection in production jurisdictions.
              </p>
              <Button type="submit" size="sm" variant="primary">Save Tax Settings</Button>
            </div>
          </form>

          {/* Subscription Statuses */}
          <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
            <div className="border-b border-[#E2E5EB] px-5 py-3.5">
              <h3 className="font-heading text-base font-bold text-[#111111]">
                Brand Subscriptions Management
              </h3>
            </div>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  <th className="px-4 py-3">Brand</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Set Status</th>
                </tr>
              </thead>
              <tbody>
                {financials.subscriptions.map((s) => (
                  <tr key={s.id} className="border-b border-[#ECEEF2] last:border-none">
                    <td className="px-4 py-3 font-semibold">{s.brands?.name ?? s.brand_id}</td>
                    <td className="px-4 py-3 uppercase">{s.plan} ({s.billing_cycle})</td>
                    <td className="px-4 py-3 capitalize font-medium">{s.status.replace("_", " ")}</td>
                    <td className="flex flex-wrap gap-1.5 px-4 py-3">
                      {(["active", "past_due", "expired", "suspended"] as const).map((st) => (
                        <Button
                          key={st}
                          size="sm"
                          variant="outline"
                          onClick={() => updateSubStatus(s.brand_id, st)}
                        >
                          {st.replace("_", " ")}
                        </Button>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "pricing" && (
        <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="px-4 py-3">Format</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Currency</th>
                <th className="px-4 py-3">Default Placement</th>
                <th className="px-4 py-3">Active</th>
                <th className="px-4 py-3">Save</th>
              </tr>
            </thead>
            <tbody>
              {(data.pricingConfigs ?? DEFAULT_AD_PRICING).map((cfg) => {
                const draft = priceDrafts[cfg.format_key] ?? {
                  dollars: String(Math.round(cfg.base_price_cents / 100)),
                  currency: cfg.currency,
                  placement: cfg.placement,
                  active: cfg.is_active,
                };
                return (
                  <tr key={cfg.format_key} className="border-b border-[#ECEEF2] last:border-none">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#111111]">{cfg.label}</div>
                      <div className="text-xs text-[#6B7280]">{cfg.format_key}</div>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        min="5"
                        value={draft.dollars}
                        onChange={(e) =>
                          setPriceDrafts((prev) => ({
                            ...prev,
                            [cfg.format_key]: { ...draft, dollars: e.target.value },
                          }))
                        }
                        className="h-9 w-24 rounded-lg border border-[#E2E5EB] px-2.5 text-sm"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={draft.currency}
                        onChange={(e) =>
                          setPriceDrafts((prev) => ({
                            ...prev,
                            [cfg.format_key]: { ...draft, currency: e.target.value },
                          }))
                        }
                        className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-2 text-xs"
                      >
                        {ALLOWED_AD_CURRENCIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={draft.placement}
                        onChange={(e) =>
                          setPriceDrafts((prev) => ({
                            ...prev,
                            [cfg.format_key]: { ...draft, placement: e.target.value },
                          }))
                        }
                        className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-2 text-xs"
                      >
                        <option value="homepage">homepage</option>
                        <option value="brand">brand</option>
                        <option value="product">product</option>
                        <option value="category">category</option>
                        <option value="search">search</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={draft.active}
                        onChange={(e) =>
                          setPriceDrafts((prev) => ({
                            ...prev,
                            [cfg.format_key]: { ...draft, active: e.target.checked },
                          }))
                        }
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Button size="sm" variant="primary" onClick={() => savePricingConfig(cfg.format_key)}>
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

      {tab === "revenue" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Gross Ad Revenue</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#111111]">
                {formatAdCurrency(data.advertisingRevenueCents ?? 0)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Refunded Ad Total</p>
              <p className="mt-1 font-heading text-2xl font-bold text-red-600">
                {formatAdCurrency(data.refundedRevenueCents ?? 0)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Total Ad Impressions</p>
              <p className="mt-1 font-heading text-2xl font-bold">
                {totalImpressions.toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Total Ad Clicks</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#315CF5]">
                {totalClicks.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  <th className="px-4 py-3">Campaign Report</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Impressions</th>
                  <th className="px-4 py-3">Clicks</th>
                  <th className="px-4 py-3">CTR</th>
                </tr>
              </thead>
              <tbody>
                {campaignsList.map((c) => (
                  <tr key={c.id} className="border-b border-[#ECEEF2] last:border-none">
                    <td className="px-4 py-3 font-semibold">{c.name}</td>
                    <td className="px-4 py-3 text-xs capitalize">{c.campaign_status.replace("_", " ")}</td>
                    <td className="px-4 py-3">{c.metrics?.impressions ?? 0}</td>
                    <td className="px-4 py-3">{c.metrics?.clicks ?? 0}</td>
                    <td className="px-4 py-3 font-semibold text-[#315CF5]">
                      {(c.metrics?.ctrPercent ?? 0).toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "users" && (
        <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
              </tr>
            </thead>
            <tbody>
              {data.users.length > 0 ? (
                data.users.map((u) => (
                  <tr key={u.id} className="border-b border-[#ECEEF2] last:border-none">
                    <td className="px-4 py-3 font-semibold">{u.full_name || "—"}</td>
                    <td className="px-4 py-3 text-[#6B7280]">{u.email}</td>
                    <td className="px-4 py-3 font-medium">{u.role}</td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-[#6B7280]">Sign in as an admin with Supabase configured to inspect users.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "payments" && (
        <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="px-4 py-3">Invoice / ID</th>
                <th className="px-4 py-3">Purpose</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.payments.length > 0 ? (
                data.payments.map((p) => (
                  <tr key={p.id} className="border-b border-[#ECEEF2] last:border-none">
                    <td className="px-4 py-3 font-mono text-xs">
                      {p.invoice_number ?? p.id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-3 capitalize">{p.payment_type}</td>
                    <td className="px-4 py-3 uppercase text-xs">{p.provider ?? "stripe"}</td>
                    <td className="px-4 py-3">
                      {formatAdCurrency(p.amount_cents, p.currency)}
                    </td>
                    <td className="px-4 py-3 capitalize text-xs font-semibold">
                      {p.status}
                    </td>
                    <td className="flex flex-wrap gap-2 px-4 py-3">
                      <LinkButton href={`/api/payments/invoices/${p.id}`} variant="outline" size="sm">
                        Invoice
                      </LinkButton>
                      {p.status === "succeeded" && (
                        <Button size="sm" variant="outline" onClick={() => handleRefund(p.id)}>
                          Issue Refund
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-[#6B7280]">No payment transactions recorded.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </DashboardShell>
  );
}
