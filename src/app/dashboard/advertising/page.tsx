"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BarChart3,
  CreditCard,
  ExternalLink,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { DashboardShell } from "@/components/DashboardShell";
import { Button, LinkButton } from "@/components/ui/Button";
import { SponsoredBadge } from "@/components/ui/Badge";
import {
  ADVERTISING_POLICIES,
  calculateCampaignPricing,
  DEFAULT_AD_PRICING,
  formatAdCurrency,
  FORMAT_LABELS,
  type AdFormatKey,
  type AdPlacement,
  type AdPricingConfig,
} from "@/lib/advertising/config";

interface OwnedBrand {
  id: string;
  name: string;
  slug: string;
  official_url: string;
  approval_status: string;
}

interface CampaignRecord {
  id: string;
  brand_id: string;
  name: string;
  format_key: AdFormatKey;
  budget_cents: number;
  currency: string;
  start_date: string;
  end_date: string;
  campaign_status: string;
  approval_status: string;
  payment_status: string;
  rejection_reason?: string | null;
  brands?: { id: string; name: string; slug: string } | null;
  advertisements?: {
    id: string;
    placement: AdPlacement;
    format: string;
    headline: string;
    description?: string;
    cta_label?: string;
    creative_url?: string | null;
    target_url: string;
    is_paused?: boolean;
  }[];
  metrics?: {
    impressions: number;
    clicks: number;
    ctrPercent: number;
  };
}

interface PaymentRecord {
  id: string;
  campaign_id: string | null;
  amount_cents: number;
  refunded_amount_cents?: number;
  currency: string;
  status: string;
  invoice_number?: string | null;
  refund_reason?: string | null;
  paid_at?: string | null;
  created_at: string;
  campaigns?: { name?: string; format_key?: string } | null;
  brands?: { name?: string } | null;
}

interface AdAnalyticsData {
  range: string;
  totals: {
    impressions: number;
    clicks: number;
    ctrPercent: number;
    totalSpentCents: number;
    activeCampaigns: number;
  };
  byPlacement: {
    placement: string;
    impressions: number;
    clicks: number;
    ctrPercent: number;
  }[];
  dailySeries: {
    date: string;
    impressions: number;
    clicks: number;
    ctrPercent: number;
  }[];
}

function AdvertisingDashboardInner() {
  const searchParams = useSearchParams();
  const { user, configured, loading: authLoading } = useAuth();
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState("30d");

  const [brands, setBrands] = useState<OwnedBrand[]>([]);
  const [pricingConfigs, setPricingConfigs] =
    useState<AdPricingConfig[]>(DEFAULT_AD_PRICING);
  const [campaigns, setCampaigns] = useState<CampaignRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [analytics, setAnalytics] = useState<AdAnalyticsData>({
    range: "30d",
    totals: {
      impressions: 0,
      clicks: 0,
      ctrPercent: 0,
      totalSpentCents: 0,
      activeCampaigns: 0,
    },
    byPlacement: [],
    dailySeries: [],
  });

  // Campaign Builder / Editor State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [brandId, setBrandId] = useState("");
  const [formatKey, setFormatKey] = useState<AdFormatKey>("featured_brand");
  const [placement, setPlacement] = useState<AdPlacement>("homepage");
  const [name, setName] = useState("");
  const [headline, setHeadline] = useState("");
  const [description, setDescription] = useState("");
  const [ctaLabel, setCtaLabel] = useState("Visit Official Site");
  const [targetUrl, setTargetUrl] = useState("");
  const [creativeUrl, setCreativeUrl] = useState("");
  const [startDate, setStartDate] = useState(
    () => new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(
    () => new Date(Date.now() + 30 * 86400 * 1000).toISOString().slice(0, 10)
  );
  const [customBudgetUsd, setCustomBudgetUsd] = useState("250");
  const [policyAccepted, setPolicyAccepted] = useState(false);
  const [uploadingCreative, setUploadingCreative] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "idle" | "error" | "success";
    text: string;
  }>({ type: "idle", text: "" });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const pricingRes = await fetch("/api/advertising/pricing");
      if (pricingRes.ok) {
        const pJson = await pricingRes.json();
        if (Array.isArray(pJson.pricing) && pJson.pricing.length > 0) {
          setPricingConfigs(pJson.pricing);
        }
      }

      if (!configured || !user) {
        setLoading(false);
        return;
      }

      const [brandsRes, campRes, payRes, analyticsRes] = await Promise.all([
        fetch("/api/brands?mine=true"),
        fetch("/api/campaigns"),
        fetch("/api/advertising/payments"),
        fetch(`/api/advertising/analytics?range=${range}`),
      ]);

      if (brandsRes.ok) {
        const bJson = await brandsRes.json();
        const bList = (bJson.brands ?? []) as OwnedBrand[];
        setBrands(bList);
        if (bList.length > 0 && !brandId) {
          setBrandId(bList[0].id);
          if (!targetUrl && bList[0].official_url) {
            setTargetUrl(bList[0].official_url);
          }
        }
      }
      if (campRes.ok) {
        const cJson = await campRes.json();
        setCampaigns(cJson.campaigns ?? []);
      }
      if (payRes.ok) {
        const payJson = await payRes.json();
        setPayments(payJson.payments ?? []);
      }
      if (analyticsRes.ok) {
        const aJson = await analyticsRes.json();
        setAnalytics(aJson);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, [configured, user, range, brandId, targetUrl]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Verify Stripe Checkout return server-side (never trusting URL flags alone)
  useEffect(() => {
    const checkoutFlag = searchParams.get("checkout");
    const sessionId = searchParams.get("session_id");
    if (checkoutFlag === "cancelled") {
      setFeedback({
        type: "error",
        text: "Checkout cancelled before completion. Campaign remains Pending Payment.",
      });
      return;
    }
    if (checkoutFlag === "success" && sessionId && configured && user) {
      fetch(
        `/api/advertising/checkout/verify?session_id=${encodeURIComponent(sessionId)}`
      )
        .then((r) => r.json())
        .then((json) => {
          if (json.verified) {
            setFeedback({
              type: "success",
              text:
                json.campaignStatus === "active"
                  ? "Payment verified by Stripe! Your campaign is now Active."
                  : "Payment verified by Stripe! Your campaign is now Under Review by moderation.",
            });
            loadData();
          } else {
            setFeedback({
              type: "error",
              text: json.error ?? "Payment not yet confirmed by Stripe.",
            });
          }
        })
        .catch(() => {});
    }
  }, [searchParams, configured, user, loadData]);

  const selectedConfig = useMemo(
    () =>
      pricingConfigs.find((c) => c.format_key === formatKey) ?? pricingConfigs[0],
    [pricingConfigs, formatKey]
  );

  const liveQuote = useMemo(() => {
    if (!selectedConfig) return { durationDays: 30, monthsBilled: 1, totalCents: 10000 };
    return calculateCampaignPricing({
      config: selectedConfig,
      startDate,
      endDate,
      customBudgetDollars: Number(customBudgetUsd) || 250,
    });
  }, [selectedConfig, startDate, endDate, customBudgetUsd]);

  const activeCampaignsList = campaigns.filter(
    (c) => c.campaign_status === "active"
  );
  const pendingCampaignsList = campaigns.filter((c) =>
    ["draft", "pending_payment", "payment_confirmed", "under_review", "approved"].includes(
      c.campaign_status
    )
  );

  const handleCreativeUpload = async (file: File) => {
    if (!brandId) {
      setFeedback({
        type: "error",
        text: "Select an owned brand before uploading ad creative.",
      });
      return;
    }
    setUploadingCreative(true);
    setFeedback({ type: "idle", text: "" });
    try {
      const fd = new FormData();
      fd.append("bucket", "ad-creatives");
      fd.append("brandId", brandId);
      fd.append("file", file);
      const res = await fetch("/api/storage/upload", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Creative upload failed." });
      } else if (json.publicUrl) {
        setCreativeUrl(json.publicUrl);
        setFeedback({ type: "success", text: "Creative image uploaded." });
      }
    } finally {
      setUploadingCreative(false);
    }
  };

  const resetBuilder = () => {
    setEditingId(null);
    setName("");
    setHeadline("");
    setDescription("");
    setCreativeUrl("");
    setPolicyAccepted(false);
  };

  const startStripeCheckout = async (campaignId: string) => {
    setFeedback({ type: "idle", text: "" });
    const res = await fetch("/api/payments/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ purpose: "advertising", campaignId }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({
        type: "error",
        text: json.error ?? "Could not start payment checkout.",
      });
      return;
    }
    if (json.checkoutUrl) {
      window.location.href = json.checkoutUrl;
      return;
    }
    if (json.orderId) {
      setFeedback({
        type: "success",
        text: `Razorpay order ${json.orderId} initialized (${json.invoiceNumber}). Complete Razorpay payment verification to enter review.`,
      });
      loadData();
    }
  };

  const handleSaveCampaign = async (payImmediately: boolean, saveAsDraft = false) => {
    setFeedback({ type: "idle", text: "" });
    if (!editingId && !policyAccepted) {
      setFeedback({
        type: "error",
        text: "Please accept BRANDORA Advertising Policies before submitting.",
      });
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        const res = await fetch(`/api/campaigns/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            headline,
            description,
            ctaLabel,
            targetUrl,
            creativeUrl,
            placement,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setFeedback({ type: "error", text: json.error ?? "Campaign update failed." });
          return;
        }
        setFeedback({ type: "success", text: "Campaign updated successfully." });
        resetBuilder();
        await loadData();
        setTab("campaigns");
        return;
      }

      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId,
          name,
          formatKey,
          placement,
          headline: headline || name,
          description,
          ctaLabel,
          targetUrl,
          creativeUrl: creativeUrl || null,
          startDate: new Date(startDate).toISOString(),
          endDate: new Date(endDate).toISOString(),
          budgetUsd:
            selectedConfig?.is_custom ? Number(customBudgetUsd) : undefined,
          policyAccepted,
          saveAsDraft,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error ?? "Campaign creation failed.",
        });
        return;
      }

      const createdId = json.campaign?.id as string | undefined;
      if (payImmediately && createdId) {
        await startStripeCheckout(createdId);
        return;
      }

      setFeedback({
        type: "success",
        text: saveAsDraft
          ? "Campaign saved as Draft."
          : "Campaign created as Pending Payment. Complete Stripe checkout to enter review.",
      });
      resetBuilder();
      await loadData();
      setTab("campaigns");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCampaignAction = async (
    c: CampaignRecord,
    action: "pause" | "resume" | "renew" | "delete"
  ) => {
    setFeedback({ type: "idle", text: "" });
    if (action === "delete") {
      const res = await fetch(`/api/campaigns/${c.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Delete failed." });
        return;
      }
      setFeedback({ type: "success", text: "Campaign deleted." });
      await loadData();
      return;
    }

    const res = await fetch(`/api/campaigns/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: json.error ?? `Action ${action} failed.` });
      return;
    }
    setFeedback({
      type: "success",
      text:
        action === "renew"
          ? "Renewal created (Pending Payment). Complete checkout to activate."
          : `Campaign ${action}d.`,
    });
    await loadData();
  };

  const openEditor = (c: CampaignRecord) => {
    const ad = c.advertisements?.[0];
    setEditingId(c.id);
    setBrandId(c.brand_id);
    setFormatKey(c.format_key);
    setPlacement(ad?.placement ?? "homepage");
    setName(c.name);
    setHeadline(ad?.headline ?? c.name);
    setDescription(ad?.description ?? "");
    setCtaLabel(ad?.cta_label ?? "Visit Official Site");
    setTargetUrl(ad?.target_url ?? "");
    setCreativeUrl(ad?.creative_url ?? "");
    setStartDate(c.start_date.slice(0, 10));
    setEndDate(c.end_date.slice(0, 10));
    setPolicyAccepted(true);
    setTab("create");
  };

  return (
    <DashboardShell
      eyebrow="BRANDORA Ad Studio"
      title="Advertising Console"
      subtitle="Create verified SPONSORED campaigns, process secure Stripe payments, and monitor real impressions, clicks, and CTR."
      statusBadge={<SponsoredBadge />}
      tabs={[
        { id: "overview", label: "Overview" },
        { id: "campaigns", label: "Campaigns", badge: campaigns.length },
        { id: "create", label: editingId ? "Edit Campaign" : "Create Campaign" },
        { id: "analytics", label: "Analytics" },
        { id: "payments", label: "Payments & Receipts", badge: payments.length },
        { id: "policies", label: "Ad Policies" },
      ]}
      activeTab={tab}
      onTabChange={setTab}
    >
      {feedback.type !== "idle" && (
        <div
          role="status"
          className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {!authLoading && (!configured || !user) && (
        <div className="mb-6 rounded-2xl border border-[#C9A45C]/40 bg-[#FAF6EE] p-5 text-sm text-[#6B532B]">
          Sign in as a registered brand owner with Supabase configured to create campaigns, process payments, and view live campaign metrics.
        </div>
      )}

      {/* 1. OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: "Active Campaigns", value: String(analytics.totals.activeCampaigns) },
              { label: "Total Impressions", value: analytics.totals.impressions.toLocaleString() },
              { label: "Total Clicks", value: analytics.totals.clicks.toLocaleString() },
              { label: "Avg. CTR", value: `${analytics.totals.ctrPercent.toFixed(2)}%` },
              { label: "Ad Spend", value: formatAdCurrency(analytics.totals.totalSpentCents) },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-[#E2E5EB] bg-white p-5"
              >
                <p className="text-xs font-medium text-[#6B7280]">{kpi.label}</p>
                <p className="mt-1 font-heading text-2xl font-bold text-[#111111]">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-heading text-lg font-bold text-[#111111]">
                  Active Advertisements ({activeCampaignsList.length})
                </h2>
                <Button size="sm" variant="primary" onClick={() => setTab("create")}>
                  <PlusCircle className="mr-1.5 h-4 w-4" />
                  New Campaign
                </Button>
              </div>
              {activeCampaignsList.length > 0 ? (
                <div className="space-y-3">
                  {activeCampaignsList.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ECEEF2] p-3.5"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <SponsoredBadge />
                          <span className="font-semibold text-sm text-[#111111]">
                            {c.name}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#6B7280]">
                          {c.metrics?.impressions ?? 0} impressions · {c.metrics?.clicks ?? 0} clicks ·{" "}
                          {(c.metrics?.ctrPercent ?? 0).toFixed(2)}% CTR
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleCampaignAction(c, "pause")}
                      >
                        Pause
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-sm text-[#6B7280]">
                  No active campaigns right now. Only paid and admin-approved campaigns become active.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
              <h2 className="mb-4 font-heading text-lg font-bold text-[#111111]">
                Pending &amp; Review Queue ({pendingCampaignsList.length})
              </h2>
              {pendingCampaignsList.length > 0 ? (
                <div className="space-y-3">
                  {pendingCampaignsList.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ECEEF2] p-3.5"
                    >
                      <div>
                        <p className="font-semibold text-sm text-[#111111]">{c.name}</p>
                        <p className="text-xs text-[#6B7280]">
                          Status: {c.campaign_status.replace("_", " ")} · Payment:{" "}
                          {c.payment_status}
                        </p>
                      </div>
                      {c.payment_status !== "confirmed" && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => startStripeCheckout(c.id)}
                        >
                          Pay {formatAdCurrency(c.budget_cents, c.currency)}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-sm text-[#6B7280]">
                  No campaigns waiting for payment or review.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. CAMPAIGNS */}
      {tab === "campaigns" && (
        <div className="space-y-4">
          {loading ? (
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-8 text-sm text-[#6B7280]">
              Loading campaigns...
            </div>
          ) : campaigns.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-10 text-center">
              <p className="mb-4 text-sm text-[#6B7280]">
                You have not created any advertising campaigns yet.
              </p>
              <Button variant="primary" onClick={() => setTab("create")}>
                Create Your First Campaign
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    <th className="px-4 py-3">Campaign</th>
                    <th className="px-4 py-3">Format &amp; Placement</th>
                    <th className="px-4 py-3">Dates &amp; Price</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Metrics</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map((c) => {
                    const ad = c.advertisements?.[0];
                    return (
                      <tr
                        key={c.id}
                        className="border-b border-[#ECEEF2] last:border-none"
                      >
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-[#111111]">{c.name}</div>
                          <div className="text-xs text-[#6B7280]">
                            {c.brands?.name ?? "Brand"}
                          </div>
                          {c.rejection_reason && (
                            <p className="mt-1 text-xs text-red-600">
                              Rejected: {c.rejection_reason}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <SponsoredBadge />
                          <div className="mt-1 text-xs text-[#111111]">
                            {FORMAT_LABELS[c.format_key] ?? c.format_key}
                          </div>
                          <div className="text-[11px] uppercase text-[#6B7280]">
                            {ad?.placement ?? "homepage"}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div className="font-semibold text-[#111111]">
                            {formatAdCurrency(c.budget_cents, c.currency)}
                          </div>
                          <div className="text-[#6B7280]">
                            {c.start_date.slice(0, 10)} → {c.end_date.slice(0, 10)}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div className="font-semibold capitalize text-[#111111]">
                            {c.campaign_status.replace("_", " ")}
                          </div>
                          <div className="text-[#6B7280]">
                            Pay: {c.payment_status} · Mod: {c.approval_status}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div>{c.metrics?.impressions ?? 0} imp</div>
                          <div>{c.metrics?.clicks ?? 0} clicks</div>
                          <div className="font-semibold text-[#315CF5]">
                            {(c.metrics?.ctrPercent ?? 0).toFixed(2)}% CTR
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1.5">
                            {c.payment_status !== "confirmed" && (
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => startStripeCheckout(c.id)}
                              >
                                <CreditCard className="mr-1 h-3.5 w-3.5" />
                                Pay
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEditor(c)}
                            >
                              Edit
                            </Button>
                            {c.campaign_status === "active" && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleCampaignAction(c, "pause")}
                              >
                                <PauseCircle className="mr-1 h-3.5 w-3.5" />
                                Pause
                              </Button>
                            )}
                            {c.campaign_status === "paused" &&
                              c.payment_status === "confirmed" &&
                              c.approval_status === "approved" && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleCampaignAction(c, "resume")}
                                >
                                  <PlayCircle className="mr-1 h-3.5 w-3.5" />
                                  Resume
                                </Button>
                              )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleCampaignAction(c, "renew")}
                            >
                              <RefreshCw className="mr-1 h-3.5 w-3.5" />
                              Renew
                            </Button>
                            {c.payment_status !== "confirmed" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleCampaignAction(c, "delete")}
                              >
                                Delete
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 3. CREATE / EDIT CAMPAIGN */}
      {tab === "create" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.35fr_0.85fr]">
          <div className="space-y-5 rounded-2xl border border-[#E2E5EB] bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold text-[#111111]">
                {editingId ? "Edit Campaign Creative & Details" : "Create Advertising Campaign"}
              </h2>
              {editingId && (
                <Button size="sm" variant="ghost" onClick={resetBuilder}>
                  Cancel Edit
                </Button>
              )}
            </div>

            {!editingId && (
              <>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#111111]">
                    Select Brand *
                  </label>
                  <select
                    value={brandId}
                    onChange={(e) => setBrandId(e.target.value)}
                    className="h-10 w-full rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm"
                  >
                    {brands.length === 0 && (
                      <option value="">Register a brand first (/brands/register)</option>
                    )}
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.approval_status})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-[#111111]">
                    1. Select Advertising Format &amp; Admin-Configured Pricing *
                  </label>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {pricingConfigs.map((cfg) => {
                      const active = cfg.format_key === formatKey;
                      return (
                        <button
                          key={cfg.format_key}
                          type="button"
                          onClick={() => {
                            setFormatKey(cfg.format_key);
                            setPlacement(cfg.placement);
                          }}
                          className={`rounded-xl border p-3.5 text-left transition-colors ${
                            active
                              ? "border-2 border-[#315CF5] bg-[#EEF2FF]"
                              : "border-[#E2E5EB] bg-white hover:border-[#CBD0D9]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-xs text-[#111111]">
                              {cfg.label}
                            </span>
                            <span className="font-heading text-sm font-bold text-[#315CF5]">
                              {cfg.is_custom
                                ? `From ${formatAdCurrency(cfg.base_price_cents, cfg.currency)}`
                                : `${formatAdCurrency(cfg.base_price_cents, cfg.currency)}/${cfg.billing_unit}`}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-[#6B7280]">
                            {cfg.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">
                  Placement Slot *
                </label>
                <select
                  value={placement}
                  onChange={(e) => setPlacement(e.target.value as AdPlacement)}
                  className="h-10 w-full rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm"
                >
                  <option value="homepage">Homepage Placement</option>
                  <option value="brand">Brand Directory Placement</option>
                  <option value="product">Product Placement</option>
                  <option value="category">Category Placement</option>
                  <option value="search">Sponsored Search Placement</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">
                  Campaign Name *
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Q4 Global Launch"
                  className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
                />
              </div>

              {!editingId && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#111111]">
                      Start Date *
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#111111]">
                      End Date *
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
                    />
                  </div>
                </>
              )}

              {selectedConfig?.is_custom && !editingId && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#111111]">
                    Custom Campaign Budget (USD, min ${(selectedConfig.base_price_cents / 100).toFixed(0)}) *
                  </label>
                  <input
                    type="number"
                    min={selectedConfig.base_price_cents / 100}
                    value={customBudgetUsd}
                    onChange={(e) => setCustomBudgetUsd(e.target.value)}
                    className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">
                  Ad Headline *
                </label>
                <input
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="e.g. Discover Precision Audio Craftsmanship"
                  className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">
                  CTA Button Label
                </label>
                <input
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="Visit Official Site"
                  className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#111111]">
                  Ad Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Concise, truthful description matching your landing page..."
                  className="w-full rounded-[10px] border border-[#E2E5EB] p-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#111111]">
                  Destination URL (HTTPS Official Brand Site) *
                </label>
                <input
                  type="url"
                  value={targetUrl}
                  onChange={(e) => setTargetUrl(e.target.value)}
                  placeholder="https://yourbrand.com/collection"
                  className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#111111]">
                  Upload Creative Image (`ad-creatives`, max 5 MB PNG/JPG/WEBP)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-[#E2E5EB] bg-[#F5F6F8] px-4 py-2 text-xs font-medium hover:bg-[#ECEEF2]">
                    <Upload className="h-4 w-4 text-[#315CF5]" />
                    {uploadingCreative ? "Uploading..." : "Upload Creative"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleCreativeUpload(f);
                      }}
                    />
                  </label>
                  <input
                    type="url"
                    value={creativeUrl}
                    onChange={(e) => setCreativeUrl(e.target.value)}
                    placeholder="Or paste HTTPS creative URL"
                    className="h-9 flex-1 rounded-[10px] border border-[#E2E5EB] px-3 text-xs"
                  />
                </div>
              </div>
            </div>

            {!editingId && (
              <label className="flex items-start gap-2.5 rounded-xl border border-[#E2E5EB] bg-[#F5F6F8] p-3.5 text-xs text-[#111111]">
                <input
                  type="checkbox"
                  checked={policyAccepted}
                  onChange={(e) => setPolicyAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#CBD0D9] text-[#315CF5]"
                />
                <span>
                  I confirm this advertisement complies with{" "}
                  <button
                    type="button"
                    onClick={() => setTab("policies")}
                    className="font-semibold text-[#315CF5] underline"
                  >
                    BRANDORA Advertising Policies
                  </button>{" "}
                  (no fraudulent ads, misleading claims, malicious websites, prohibited items, or copyright infringement).
                </span>
              </label>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <Button
                type="button"
                variant="primary"
                disabled={submitting}
                onClick={() => handleSaveCampaign(true, false)}
              >
                {editingId
                  ? "Save Changes"
                  : `Submit & Pay ${formatAdCurrency(liveQuote.totalCents, selectedConfig?.currency ?? "USD")}`}
              </Button>
              {!editingId && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={submitting}
                  onClick={() => handleSaveCampaign(false, true)}
                >
                  Save as Draft
                </Button>
              )}
            </div>
          </div>

          {/* Live Sponsored Preview & Quote Summary */}
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#C9A45C]/50 bg-[#FAF6EE] p-5">
              <div className="mb-3 flex items-center gap-2">
                <SponsoredBadge />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9E7935]">
                  Live {placement} Preview
                </span>
              </div>
              <div className="rounded-xl border border-[#E6D6B8] bg-white p-4 space-y-3">
                {creativeUrl && (
                  <img
                    src={creativeUrl}
                    alt="Creative preview"
                    className="h-32 w-full rounded-lg border border-[#E2E5EB] object-cover"
                  />
                )}
                <div className="flex items-center gap-2">
                  <SponsoredBadge />
                  <span className="text-xs text-[#6B7280]">
                    {brands.find((b) => b.id === brandId)?.name ?? "Your Brand"}
                  </span>
                </div>
                <h3 className="font-heading text-base font-bold text-[#111111]">
                  {headline || name || "Your Sponsored Headline"}
                </h3>
                <p className="text-xs text-[#6B7280]">
                  {description || "Your campaign copy appears here with visible SPONSORED separation."}
                </p>
                <span className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#111111] px-3.5 py-2 text-xs font-medium text-white">
                  {ctaLabel || "Visit Official Site"}
                  <ExternalLink className="h-3 w-3" />
                </span>
              </div>
            </div>

            {!editingId && selectedConfig && (
              <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-2.5 text-sm">
                <h3 className="font-heading text-base font-bold text-[#111111]">
                  Pricing Review
                </h3>
                <div className="flex justify-between text-xs text-[#6B7280]">
                  <span>Format</span>
                  <span className="font-medium text-[#111111]">
                    {selectedConfig.label}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-[#6B7280]">
                  <span>Campaign Duration</span>
                  <span>
                    {liveQuote.durationDays} days ({liveQuote.monthsBilled}{" "}
                    {selectedConfig.billing_unit === "campaign" ? "campaign" : "billing mo"})
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#ECEEF2] pt-2.5 font-heading text-lg font-bold text-[#111111]">
                  <span>Total Due</span>
                  <span>
                    {formatAdCurrency(liveQuote.totalCents, selectedConfig.currency)}
                  </span>
                </div>
                <p className="text-[11px] text-[#6B7280]">
                  Processed securely via Stripe Checkout. Card details never touch BRANDORA servers. Campaigns activate only after verified payment and admin moderation approval.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. ANALYTICS */}
      {tab === "analytics" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-heading text-lg font-bold text-[#111111]">
              Real Campaign Telemetry
            </h2>
            <div className="flex gap-2">
              {(["7d", "30d", "90d", "all"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    range === r
                      ? "bg-[#111111] text-white"
                      : "border border-[#E2E5EB] bg-white text-[#6B7280]"
                  }`}
                >
                  {r === "all" ? "All Time" : `Last ${r}`}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Impressions (Deduped)</p>
              <p className="mt-1 font-heading text-2xl font-bold">
                {analytics.totals.impressions.toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Clicks (Deduped)</p>
              <p className="mt-1 font-heading text-2xl font-bold">
                {analytics.totals.clicks.toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">CTR ((Clicks/Imp) × 100)</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#315CF5]">
                {analytics.totals.ctrPercent.toFixed(2)}%
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Net Spend</p>
              <p className="mt-1 font-heading text-2xl font-bold">
                {formatAdCurrency(analytics.totals.totalSpentCents)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
              <h3 className="mb-4 flex items-center gap-2 font-heading text-base font-bold text-[#111111]">
                <BarChart3 className="h-4 w-4 text-[#315CF5]" />
                Performance by Placement
              </h3>
              {analytics.byPlacement.length > 0 ? (
                <div className="space-y-3">
                  {analytics.byPlacement.map((p) => {
                    const maxImp = Math.max(
                      1,
                      ...analytics.byPlacement.map((x) => x.impressions)
                    );
                    const pct = Math.round((p.impressions / maxImp) * 100);
                    return (
                      <div key={p.placement} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold capitalize text-[#111111]">
                            {p.placement}
                          </span>
                          <span className="text-[#6B7280]">
                            {p.impressions} imp · {p.clicks} clicks ·{" "}
                            <strong className="text-[#315CF5]">
                              {p.ctrPercent.toFixed(2)}% CTR
                            </strong>
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-[#F5F6F8]">
                          <div
                            className="h-2.5 rounded-full bg-[#315CF5]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-[#6B7280]">
                  No placement events recorded in this date window yet.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
              <h3 className="mb-4 font-heading text-base font-bold text-[#111111]">
                Daily Delivery Breakdown
              </h3>
              {analytics.dailySeries.length > 0 ? (
                <div className="space-y-2.5">
                  {analytics.dailySeries.map((d) => (
                    <div
                      key={d.date}
                      className="flex items-center justify-between border-b border-[#ECEEF2] pb-2 text-xs last:border-none"
                    >
                      <span className="font-medium text-[#111111]">{d.date}</span>
                      <span className="text-[#6B7280]">
                        {d.impressions} imp · {d.clicks} clicks · {d.ctrPercent.toFixed(2)}% CTR
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#6B7280]">
                  Daily series will populate automatically from live impression and click telemetry.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. PAYMENTS & RECEIPTS */}
      {tab === "payments" && (
        <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Receipt</th>
              </tr>
            </thead>
            <tbody>
              {payments.length > 0 ? (
                payments.map((p) => (
                  <tr
                    key={p.id}
                    className="border-b border-[#ECEEF2] last:border-none"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold">
                      {p.invoice_number ?? p.id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-3">
                      {p.campaigns?.name ?? "Advertising Payment"}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {formatAdCurrency(p.amount_cents, p.currency)}
                    </td>
                    <td className="px-4 py-3 capitalize text-xs font-semibold">
                      {p.status}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">
                      {String(p.paid_at ?? p.created_at).slice(0, 10)}
                    </td>
                    <td className="px-4 py-3">
                      <LinkButton
                        href={`/api/payments/invoices/${p.id}`}
                        variant="outline"
                        size="sm"
                      >
                        View Invoice
                      </LinkButton>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#6B7280]">
                    No advertising transactions recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 6. ADVERTISING POLICIES */}
      {tab === "policies" && (
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 text-[#C9A45C]" />
            <h2 className="font-heading text-lg font-bold text-[#111111]">
              BRANDORA Advertising Moderation Policies
            </h2>
          </div>
          <p className="text-sm text-[#6B7280]">
            Every paid placement is manually reviewed against BRANDORA trust standards. Submissions violating any policy below are rejected with an explicit reason and eligible for admin refund review.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {ADVERTISING_POLICIES.map((pol) => (
              <div
                key={pol.code}
                className="rounded-xl border border-[#ECEEF2] bg-[#F5F6F8] p-4"
              >
                <h3 className="font-heading text-sm font-bold text-[#111111]">
                  {pol.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
                  {pol.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </DashboardShell>
  );
}

export default function AdvertisingDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1280px] px-5 py-12 text-sm text-[#6B7280]">
          Loading advertising console...
        </div>
      }
    >
      <AdvertisingDashboardInner />
    </Suspense>
  );
}
