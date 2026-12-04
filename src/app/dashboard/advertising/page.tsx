"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BarChart3,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  MessageSquareWarning,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  StopCircle,
  Upload,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { DashboardShell } from "@/components/DashboardShell";
import { Button, LinkButton } from "@/components/ui/Button";
import { SponsoredBadge } from "@/components/ui/Badge";
import {
  ADVERTISING_POLICIES,
  calculateCampaignPricing,
  CAMPAIGN_STATUS_META,
  DEFAULT_AD_PRICING,
  formatAdCurrency,
  FORMAT_LABELS,
  PLACEMENT_METADATA,
  type AdFormatKey,
  type AdPlacement,
  type AdPricingConfig,
  type CampaignLifecycleStatus,
} from "@/lib/advertising/config";

interface OwnedBrand {
  id: string;
  name: string;
  slug: string;
  official_url: string;
  approval_status: string;
}

interface AdvertiserAccount {
  id: string;
  company_name: string;
  business_type: string;
  website_url: string;
  country: string;
  contact_email: string;
  logo_url: string | null;
  verification_doc_path: string | null;
  tax_id: string | null;
  terms_accepted: boolean;
  status: string;
  moderation_reason?: string | null;
}

interface CampaignRecord {
  id: string;
  brand_id: string | null;
  name: string;
  description?: string;
  format_key: AdFormatKey;
  pricing_model?: string;
  budget_cents: number;
  spent_cents?: number;
  currency: string;
  start_date: string;
  end_date: string;
  target_country?: string | null;
  frequency_cap_per_session?: number;
  audience_targeting?: { countries?: string[]; categories?: string[]; languages?: string[] };
  campaign_status: string;
  approval_status: string;
  payment_status: string;
  rejection_reason?: string | null;
  brands?: { id: string; name: string; slug: string } | null;
  advertiser_accounts?: { id: string; company_name: string } | null;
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
    conversions?: number;
    ctrPercent: number;
    remainingBudgetCents?: number;
  };
}

interface PaymentRecord {
  id: string;
  campaign_id: string | null;
  amount_cents: number;
  subtotal_cents?: number | null;
  tax_cents?: number | null;
  refunded_amount_cents?: number;
  currency: string;
  status: string;
  provider?: string;
  invoice_number?: string | null;
  refund_reason?: string | null;
  paid_at?: string | null;
  created_at: string;
  campaigns?: { name?: string; format_key?: string } | null;
  brands?: { name?: string } | null;
}

interface ComplaintRecord {
  id: string;
  category: string;
  subject: string;
  details: string;
  status: string;
  resolution_notes?: string | null;
  created_at: string;
  campaigns?: { name?: string } | null;
}

interface AdAnalyticsData {
  range: string;
  totals: {
    impressions: number;
    clicks: number;
    conversions?: number;
    ctrPercent: number;
    totalSpentCents: number;
    remainingBudgetCents?: number;
    activeCampaigns: number;
  };
  byPlacement: {
    placement: string;
    impressions: number;
    clicks: number;
    conversions?: number;
    ctrPercent: number;
  }[];
  dailySeries: {
    date: string;
    impressions: number;
    clicks: number;
    conversions?: number;
    ctrPercent: number;
  }[];
}

function AdvertisingDashboardInner() {
  const searchParams = useSearchParams();
  const { user, configured, loading: authLoading } = useAuth();
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState("30d");
  const [fromFilter, setFromFilter] = useState("");
  const [toFilter, setToFilter] = useState("");

  const [brands, setBrands] = useState<OwnedBrand[]>([]);
  const [advertiser, setAdvertiser] = useState<AdvertiserAccount | null>(null);
  const [privacyNotice, setPrivacyNotice] = useState<{
    retention_days?: number;
    require_tracking_consent?: boolean;
  } | null>(null);
  const [pricingConfigs, setPricingConfigs] = useState<AdPricingConfig[]>(DEFAULT_AD_PRICING);
  const [campaigns, setCampaigns] = useState<CampaignRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [analytics, setAnalytics] = useState<AdAnalyticsData>({
    range: "30d",
    totals: {
      impressions: 0,
      clicks: 0,
      conversions: 0,
      ctrPercent: 0,
      totalSpentCents: 0,
      remainingBudgetCents: 0,
      activeCampaigns: 0,
    },
    byPlacement: [],
    dailySeries: [],
  });

  // Advertiser Onboarding State
  const [advCompany, setAdvCompany] = useState("");
  const [advType, setAdvType] = useState("brand");
  const [advWebsite, setAdvWebsite] = useState("");
  const [advCountry, setAdvCountry] = useState("United States");
  const [advEmail, setAdvEmail] = useState("");
  const [advTaxId, setAdvTaxId] = useState("");
  const [advLogoUrl, setAdvLogoUrl] = useState("");
  const [advDocPath, setAdvDocPath] = useState("");
  const [advTerms, setAdvTerms] = useState(false);
  const [advSaving, setAdvSaving] = useState(false);

  // Campaign Builder State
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
  const [targetCountry, setTargetCountry] = useState("Global");
  const [targetLanguages, setTargetLanguages] = useState("en");
  const [targetCategories, setTargetCategories] = useState("");
  const [frequencyCap, setFrequencyCap] = useState("3");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(
    () => new Date(Date.now() + 30 * 86400 * 1000).toISOString().slice(0, 10)
  );
  const [customBudgetUsd, setCustomBudgetUsd] = useState("250");
  const [policyAccepted, setPolicyAccepted] = useState(false);
  const [uploadingCreative, setUploadingCreative] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Complaint Form State
  const [compCategory, setCompCategory] = useState("billing");
  const [compCampaignId, setCompCampaignId] = useState("");
  const [compSubject, setCompSubject] = useState("");
  const [compDetails, setCompDetails] = useState("");

  const [feedback, setFeedback] = useState<{
    type: "idle" | "error" | "success";
    text: string;
  }>({ type: "idle", text: "" });

  const analyticsQueryString = useMemo(() => {
    const qs = new URLSearchParams({ range });
    if (fromFilter) qs.set("from", fromFilter);
    if (toFilter) qs.set("to", toFilter);
    return qs.toString();
  }, [range, fromFilter, toFilter]);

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

      const [advRes, campRes, payRes, analyticsRes, compRes] = await Promise.all([
        fetch("/api/advertising/advertisers"),
        fetch("/api/campaigns"),
        fetch("/api/advertising/payments"),
        fetch(`/api/advertising/analytics?${analyticsQueryString}`),
        fetch("/api/advertising/complaints"),
      ]);

      if (advRes.ok) {
        const aJson = await advRes.json();
        const bList = (aJson.ownedBrands ?? []) as OwnedBrand[];
        setBrands(bList);
        if (bList.length > 0 && !brandId) {
          setBrandId(bList[0].id);
          if (!targetUrl && bList[0].official_url) {
            setTargetUrl(bList[0].official_url);
          }
        }
        if (aJson.advertiser) {
          const av = aJson.advertiser as AdvertiserAccount;
          setAdvertiser(av);
          setAdvCompany(av.company_name);
          setAdvType(av.business_type);
          setAdvWebsite(av.website_url);
          setAdvCountry(av.country);
          setAdvEmail(av.contact_email);
          setAdvTaxId(av.tax_id ?? "");
          setAdvLogoUrl(av.logo_url ?? "");
          setAdvDocPath(av.verification_doc_path ?? "");
          setAdvTerms(Boolean(av.terms_accepted));
          if (!targetUrl && av.website_url) setTargetUrl(av.website_url);
        } else if (user.email && !advEmail) {
          setAdvEmail(user.email);
        }
        if (aJson.privacySettings) {
          setPrivacyNotice(aJson.privacySettings);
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
      if (compRes.ok) {
        const cmpJson = await compRes.json();
        setComplaints(cmpJson.complaints ?? []);
      }
    } catch {
      // transient network resilience
    } finally {
      setLoading(false);
    }
  }, [configured, user, analyticsQueryString, brandId, targetUrl, advEmail]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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
      fetch(`/api/advertising/checkout/verify?session_id=${encodeURIComponent(sessionId)}`)
        .then((r) => r.json())
        .then((json) => {
          if (json.verified) {
            setFeedback({
              type: "success",
              text:
                json.campaignStatus === "active"
                  ? "Payment verified! Your campaign is now Active."
                  : json.campaignStatus === "scheduled"
                  ? "Payment verified! Your approved campaign is Scheduled for its start date."
                  : "Payment verified! Your campaign is now Under Review by moderation.",
            });
            void loadData();
          } else {
            setFeedback({
              type: "error",
              text: json.error ?? "Payment not yet confirmed by payment gateway.",
            });
          }
        })
        .catch(() => {});
    }
  }, [searchParams, configured, user, loadData]);

  const selectedConfig = useMemo(
    () => pricingConfigs.find((c) => c.format_key === formatKey) ?? pricingConfigs[0],
    [pricingConfigs, formatKey]
  );

  const liveQuote = useMemo(() => {
    if (!selectedConfig) {
      return {
        durationDays: 30,
        monthsBilled: 1,
        totalCents: 10000,
        pricingModel: "flat_rate" as const,
        unitPriceCents: 10000,
        minBudgetCents: 3000,
      };
    }
    return calculateCampaignPricing({
      config: selectedConfig,
      startDate,
      endDate,
      customBudgetDollars: Number(customBudgetUsd) || 250,
      country: targetCountry,
    });
  }, [selectedConfig, startDate, endDate, customBudgetUsd, targetCountry]);

  const activeCampaignsList = campaigns.filter((c) => c.campaign_status === "active");
  const pendingCampaignsList = campaigns.filter((c) =>
    ["draft", "pending_payment", "payment_confirmed", "pending_review", "under_review", "approved", "scheduled"].includes(
      c.campaign_status
    )
  );
  const totalRemainingBudget = campaigns.reduce(
    (acc, c) => acc + Math.max(0, (c.budget_cents ?? 0) - (c.spent_cents ?? 0)),
    0
  );

  const uploadScopedFile = async (
    file: File,
    bucket: "ad-creatives" | "brand-logos" | "verification-evidence"
  ) => {
    setUploadingCreative(true);
    setFeedback({ type: "idle", text: "" });
    try {
      const fd = new FormData();
      fd.append("bucket", bucket);
      if (brandId) {
        fd.append("brandId", brandId);
      } else {
        fd.append("advertiserScope", "true");
      }
      fd.append("file", file);
      const res = await fetch("/api/storage/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "File upload failed." });
        return null;
      }
      return json as { publicUrl: string | null; storagePath: string };
    } finally {
      setUploadingCreative(false);
    }
  };

  const handleSaveAdvertiser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdvSaving(true);
    setFeedback({ type: "idle", text: "" });
    try {
      const res = await fetch("/api/advertising/advertisers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: brandId || null,
          companyName: advCompany,
          businessType: advType,
          websiteUrl: advWebsite,
          country: advCountry,
          contactEmail: advEmail,
          logoUrl: advLogoUrl || null,
          verificationDocPath: advDocPath || null,
          taxId: advTaxId || null,
          termsAccepted: advTerms,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Advertiser registration failed." });
        return;
      }
      setAdvertiser(json.advertiser);
      setFeedback({
        type: "success",
        text: "Advertiser registration saved. An administrator will review verification details.",
      });
      await loadData();
    } finally {
      setAdvSaving(false);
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

  const startCheckout = async (campaignId: string) => {
    setFeedback({ type: "idle", text: "" });
    const res = await fetch("/api/payments/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ purpose: "advertising", campaignId }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: json.error ?? "Could not initialize checkout." });
      return;
    }
    if (json.checkoutUrl) {
      window.location.href = json.checkoutUrl;
      return;
    }
    if (json.orderId) {
      setFeedback({
        type: "success",
        text: `Razorpay order ${json.orderId} initialized (${json.invoiceNumber}). Complete Razorpay payment verification to proceed.`,
      });
      await loadData();
    }
  };

  const handleSaveCampaign = async (mode: "pay" | "draft" | "review") => {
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
      const targeting = {
        countries: targetCountry
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        languages: targetLanguages
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        categories: targetCategories
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      };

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
            targetCountry,
            audienceTargeting: targeting,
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
          brandId: brandId || null,
          name,
          formatKey,
          placement,
          headline: headline || name,
          description,
          ctaLabel,
          targetUrl,
          creativeUrl: creativeUrl || null,
          targetCountry,
          frequencyCapPerSession: Number(frequencyCap) || 3,
          audienceTargeting: targeting,
          startDate: new Date(startDate).toISOString(),
          endDate: new Date(endDate).toISOString(),
          budgetUsd:
            selectedConfig?.is_custom || selectedConfig?.pricing_model !== "flat_rate"
              ? Number(customBudgetUsd)
              : undefined,
          policyAccepted,
          saveAsDraft: mode === "draft",
          submitForReview: mode === "review",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Campaign creation failed." });
        return;
      }

      const createdId = json.campaign?.id as string | undefined;
      if (mode === "pay" && createdId) {
        await startCheckout(createdId);
        return;
      }

      setFeedback({
        type: "success",
        text:
          mode === "draft"
            ? "Campaign saved as Draft."
            : "Campaign submitted for review! Complete checkout before activation.",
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
    action: "pause" | "resume" | "end" | "renew" | "submit_review" | "delete"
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
          ? "Renewal created (Pending Payment)."
          : `Campaign updated (${action.replace("_", " ")}).`,
    });
    await loadData();
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback({ type: "idle", text: "" });
    const res = await fetch("/api/advertising/complaints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: compCategory,
        campaignId: compCampaignId || null,
        subject: compSubject,
        details: compDetails,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: json.error ?? "Failed to submit complaint." });
      return;
    }
    setCompSubject("");
    setCompDetails("");
    setFeedback({ type: "success", text: "Complaint submitted for admin review." });
    await loadData();
  };

  const openEditor = (c: CampaignRecord) => {
    const ad = c.advertisements?.[0];
    setEditingId(c.id);
    setBrandId(c.brand_id ?? "");
    setFormatKey(c.format_key);
    setPlacement(ad?.placement ?? "homepage");
    setName(c.name);
    setHeadline(ad?.headline ?? c.name);
    setDescription(ad?.description ?? c.description ?? "");
    setCtaLabel(ad?.cta_label ?? "Visit Official Site");
    setTargetUrl(ad?.target_url ?? "");
    setCreativeUrl(ad?.creative_url ?? "");
    setTargetCountry(c.target_country ?? "Global");
    setStartDate(c.start_date.slice(0, 10));
    setEndDate(c.end_date.slice(0, 10));
    setPolicyAccepted(true);
    setTab("create");
  };

  return (
    <DashboardShell
      eyebrow="BRANDORA Global Ad Network"
      title="Self-Service Advertising Manager"
      subtitle="Register your advertiser profile, target all 8 BRANDORA discovery surfaces, verify checkout, and track anonymized non-PII analytics."
      statusBadge={<SponsoredBadge />}
      tabs={[
        { id: "overview", label: "Overview" },
        { id: "account", label: "Advertiser Account" },
        { id: "campaigns", label: "Campaigns", badge: campaigns.length },
        { id: "create", label: editingId ? "Edit Campaign" : "Create Campaign" },
        { id: "analytics", label: "Analytics & Reports" },
        { id: "payments", label: "Billing & Disputes", badge: payments.length },
        { id: "policies", label: "Compliance & Privacy" },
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
          Sign in to apply for a BRANDORA Advertiser account, create Sponsored placements across 8 network surfaces, and monitor campaign analytics.
        </div>
      )}

      {user && advertiser && advertiser.status !== "approved" && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <div>
            <strong>Advertiser Account Status: {advertiser.status.replace("_", " ").toUpperCase()}</strong>
            {advertiser.moderation_reason && <span className="ml-2">— {advertiser.moderation_reason}</span>}
          </div>
          <Button size="sm" variant="outline" onClick={() => setTab("account")}>
            View Onboarding Details
          </Button>
        </div>
      )}

      {/* 1. OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: "Total Campaigns", value: String(campaigns.length), sub: `${activeCampaignsList.length} active · ${pendingCampaignsList.length} pending` },
              { label: "Eligible Impressions", value: analytics.totals.impressions.toLocaleString(), sub: `CTR ${analytics.totals.ctrPercent.toFixed(2)}%` },
              { label: "Valid Clicks", value: analytics.totals.clicks.toLocaleString(), sub: `${analytics.totals.conversions ?? 0} tracked conversions` },
              { label: "Total Spend / Remaining", value: formatAdCurrency(analytics.totals.totalSpentCents), sub: `Remaining budget: ${formatAdCurrency(totalRemainingBudget)}` },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
                <p className="text-xs font-medium text-[#6B7280]">{kpi.label}</p>
                <p className="mt-1 font-heading text-2xl font-bold text-[#111111]">{kpi.value}</p>
                <p className="mt-1 text-[11px] text-[#6B7280]">{kpi.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-heading text-lg font-bold text-[#111111]">
                  Active Campaigns ({activeCampaignsList.length})
                </h2>
                <Button size="sm" variant="primary" onClick={() => setTab("create")}>
                  <PlusCircle className="mr-1.5 h-4 w-4" />
                  New Campaign
                </Button>
              </div>
              {activeCampaignsList.length > 0 ? (
                <div className="space-y-3">
                  {activeCampaignsList.map((c) => (
                    <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ECEEF2] p-3.5">
                      <div>
                        <div className="flex items-center gap-2">
                          <SponsoredBadge />
                          <span className="text-sm font-semibold text-[#111111]">{c.name}</span>
                        </div>
                        <p className="mt-1 text-xs text-[#6B7280]">
                          {c.metrics?.impressions ?? 0} imp · {c.metrics?.clicks ?? 0} clicks · Remaining:{" "}
                          {formatAdCurrency(Math.max(0, c.budget_cents - (c.spent_cents ?? 0)), c.currency)}
                        </p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => void handleCampaignAction(c, "pause")}>
                        Pause
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-sm text-[#6B7280]">
                  No active campaigns right now. Only paid and admin-approved campaigns serve Sponsored slots.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
              <h2 className="mb-4 font-heading text-lg font-bold text-[#111111]">
                Recent Activity &amp; Pending Actions ({pendingCampaignsList.length})
              </h2>
              {pendingCampaignsList.length > 0 ? (
                <div className="space-y-3">
                  {pendingCampaignsList.slice(0, 6).map((c) => {
                    const meta = CAMPAIGN_STATUS_META[c.campaign_status as CampaignLifecycleStatus];
                    return (
                      <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ECEEF2] p-3.5">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-[#111111]">{c.name}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta?.badgeClass ?? "bg-slate-100"}`}>
                              {meta?.label ?? c.campaign_status}
                            </span>
                          </div>
                          <p className="text-xs text-[#6B7280]">
                            Payment: {c.payment_status} · Review: {c.approval_status}
                          </p>
                        </div>
                        {c.payment_status !== "confirmed" && (
                          <Button size="sm" variant="primary" onClick={() => void startCheckout(c.id)}>
                            Pay {formatAdCurrency(c.budget_cents, c.currency)}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="py-6 text-sm text-[#6B7280]">
                  No pending campaigns in your queue. Register as an advertiser or launch a campaign to get started.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. ADVERTISER ONBOARDING */}
      {tab === "account" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.3fr_0.7fr]">
          <form onSubmit={handleSaveAdvertiser} className="space-y-4 rounded-2xl border border-[#E2E5EB] bg-white p-6">
            <h2 className="font-heading text-lg font-bold text-[#111111]">
              Advertiser Registration &amp; Verification
            </h2>
            <p className="text-xs text-[#6B7280]">
              Uses your single BRANDORA profile account. Submit business information, branding, and verification evidence when required.
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">Company / Advertiser Name *</label>
                <input required value={advCompany} onChange={(e) => setAdvCompany(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">Business Type *</label>
                <select value={advType} onChange={(e) => setAdvType(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm">
                  <option value="brand">Brand / Consumer Label</option>
                  <option value="manufacturer">Manufacturer / OEM</option>
                  <option value="supplier">B2B Supplier / Wholesaler</option>
                  <option value="distributor">Distributor / Importer</option>
                  <option value="agency">Authorized Media Agency</option>
                  <option value="merchant">Authorized Retailer</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">Official Website URL *</label>
                <input required type="url" value={advWebsite} onChange={(e) => setAdvWebsite(e.target.value)} placeholder="https://company.com" className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">Business Contact Email *</label>
                <input required type="email" value={advEmail} onChange={(e) => setAdvEmail(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">Country / Jurisdiction *</label>
                <input required value={advCountry} onChange={(e) => setAdvCountry(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">Tax / GST / VAT ID (Optional)</label>
                <input value={advTaxId} onChange={(e) => setAdvTaxId(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">Upload Company Logo (PNG/JPG/SVG/WEBP)</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const up = await uploadScopedFile(f, "brand-logos");
                    if (up?.publicUrl) setAdvLogoUrl(up.publicUrl);
                  }}
                  className="text-xs"
                />
                {advLogoUrl && <p className="mt-1 truncate text-[11px] text-emerald-700">Uploaded logo ready</p>}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">Verification Document (PDF/Image)</label>
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const up = await uploadScopedFile(f, "verification-evidence");
                    if (up?.storagePath) setAdvDocPath(up.storagePath);
                  }}
                  className="text-xs"
                />
                {advDocPath && <p className="mt-1 truncate text-[11px] text-emerald-700">Document path: {advDocPath}</p>}
              </div>
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-[#E2E5EB] bg-[#F5F6F8] p-3 text-xs">
              <input type="checkbox" checked={advTerms} onChange={(e) => setAdvTerms(e.target.checked)} className="mt-0.5 h-4 w-4" />
              <span>
                I accept the{" "}
                <Link href="/legal/advertising-policy" className="font-semibold text-[#315CF5] underline">
                  BRANDORA Advertising Terms &amp; Policies
                </Link>{" "}
                and confirm all submitted brand assets are authorized.
              </span>
            </label>

            <Button type="submit" variant="primary" disabled={advSaving || uploadingCreative}>
              {advSaving ? "Submitting..." : advertiser ? "Update Advertiser Application" : "Register Advertiser Account"}
            </Button>
          </form>

          <div className="space-y-4 rounded-2xl border border-[#E2E5EB] bg-white p-6">
            <h3 className="font-heading text-base font-bold text-[#111111]">Account Review Status</h3>
            {advertiser ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#315CF5]" />
                  <span className="font-semibold uppercase">{advertiser.status.replace("_", " ")}</span>
                </div>
                <p className="text-[#6B7280]">Company: {advertiser.company_name}</p>
                <p className="text-[#6B7280]">Website: {advertiser.website_url}</p>
                {advertiser.moderation_reason && (
                  <div className="rounded-lg bg-amber-50 p-3 text-amber-900">
                    Moderator note: {advertiser.moderation_reason}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#6B7280]">
                {brands.length > 0
                  ? "You already own registered brands and can create campaigns directly, or complete advertiser registration for B2B/network advertising."
                  : "Complete the application form to unlock campaign creation across BRANDORA."}
              </p>
            )}
          </div>
        </div>
      )}

      {/* 3. CAMPAIGNS TABLE */}
      {tab === "campaigns" && (
        <div className="space-y-4">
          {loading ? (
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-8 text-sm text-[#6B7280]">Loading campaigns...</div>
          ) : campaigns.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-10 text-center">
              <p className="mb-4 text-sm text-[#6B7280]">No advertising campaigns created yet.</p>
              <Button variant="primary" onClick={() => setTab("create")}>Create Your First Campaign</Button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    <th className="px-4 py-3">Campaign</th>
                    <th className="px-4 py-3">Placement &amp; Model</th>
                    <th className="px-4 py-3">Budget &amp; Schedule</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Performance</th>
                    <th className="px-4 py-3">Controls</th>
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map((c) => {
                    const ad = c.advertisements?.[0];
                    const meta = CAMPAIGN_STATUS_META[c.campaign_status as CampaignLifecycleStatus];
                    const rem = Math.max(0, c.budget_cents - (c.spent_cents ?? 0));
                    return (
                      <tr key={c.id} className="border-b border-[#ECEEF2] last:border-none">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-[#111111]">{c.name}</div>
                          <div className="text-xs text-[#6B7280]">
                            {c.brands?.name ?? c.advertiser_accounts?.company_name ?? "Advertiser"}
                          </div>
                          {c.rejection_reason && (
                            <p className="mt-1 text-xs text-red-600">Rejected: {c.rejection_reason}</p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <SponsoredBadge />
                          <div className="mt-1 font-medium text-[#111111]">
                            {FORMAT_LABELS[c.format_key] ?? c.format_key}
                          </div>
                          <div className="text-[11px] uppercase text-[#6B7280]">
                            {ad?.placement ?? "homepage"} · {c.pricing_model ?? "flat_rate"}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div className="font-semibold text-[#111111]">
                            Budget: {formatAdCurrency(c.budget_cents, c.currency)}
                          </div>
                          <div className="text-[#6B7280]">
                            Remaining: {formatAdCurrency(rem, c.currency)}
                          </div>
                          <div className="text-[#6B7280]">
                            {c.start_date.slice(0, 10)} → {c.end_date.slice(0, 10)}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta?.badgeClass ?? "bg-slate-100"}`}>
                            {meta?.label ?? c.campaign_status}
                          </span>
                          <div className="mt-1 text-[#6B7280]">
                            Pay: {c.payment_status} · Mod: {c.approval_status}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <div>{c.metrics?.impressions ?? 0} imp · {c.metrics?.clicks ?? 0} clk</div>
                          <div>{c.metrics?.conversions ?? 0} conv</div>
                          <div className="font-semibold text-[#315CF5]">{(c.metrics?.ctrPercent ?? 0).toFixed(2)}% CTR</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1.5">
                            {c.campaign_status === "draft" && (
                              <Button size="sm" variant="outline" onClick={() => void handleCampaignAction(c, "submit_review")}>
                                Submit Review
                              </Button>
                            )}
                            {c.payment_status !== "confirmed" && !["completed", "cancelled"].includes(c.campaign_status) && (
                              <Button size="sm" variant="primary" onClick={() => void startCheckout(c.id)}>
                                <CreditCard className="mr-1 h-3.5 w-3.5" />
                                Pay
                              </Button>
                            )}
                            <Button size="sm" variant="outline" onClick={() => openEditor(c)}>Edit</Button>
                            {c.campaign_status === "active" && (
                              <Button size="sm" variant="outline" onClick={() => void handleCampaignAction(c, "pause")}>
                                <PauseCircle className="mr-1 h-3.5 w-3.5" />
                                Pause
                              </Button>
                            )}
                            {c.campaign_status === "paused" && c.payment_status === "confirmed" && c.approval_status === "approved" && (
                              <Button size="sm" variant="secondary" onClick={() => void handleCampaignAction(c, "resume")}>
                                <PlayCircle className="mr-1 h-3.5 w-3.5" />
                                Resume
                              </Button>
                            )}
                            {["active", "paused", "scheduled"].includes(c.campaign_status) && (
                              <Button size="sm" variant="ghost" onClick={() => void handleCampaignAction(c, "end")}>
                                <StopCircle className="mr-1 h-3.5 w-3.5" />
                                End
                              </Button>
                            )}
                            <Button size="sm" variant="ghost" onClick={() => void handleCampaignAction(c, "renew")}>
                              <RefreshCw className="mr-1 h-3.5 w-3.5" />
                              Renew
                            </Button>
                            {c.payment_status !== "confirmed" && (
                              <Button size="sm" variant="ghost" onClick={() => void handleCampaignAction(c, "delete")}>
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

      {/* 4. CREATE / EDIT CAMPAIGN */}
      {tab === "create" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.35fr_0.85fr]">
          <div className="space-y-5 rounded-2xl border border-[#E2E5EB] bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold text-[#111111]">
                {editingId ? "Edit Campaign Creative & Targeting" : "Create Self-Service Campaign"}
              </h2>
              {editingId && (
                <Button size="sm" variant="ghost" onClick={resetBuilder}>Cancel Edit</Button>
              )}
            </div>

            {!editingId && (
              <>
                {brands.length > 0 && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#111111]">
                      Associated Brand (Optional if Approved Advertiser)
                    </label>
                    <select value={brandId} onChange={(e) => setBrandId(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm">
                      <option value="">Use Verified Advertiser Account ({advertiser?.company_name ?? "Self"})</option>
                      {brands.map((b) => (
                        <option key={b.id} value={b.id}>{b.name} ({b.approval_status})</option>
                      ))}
                    </select>
                  </div>
                )}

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
                            <span className="text-xs font-semibold text-[#111111]">{cfg.label}</span>
                            <span className="font-heading text-sm font-bold text-[#315CF5]">
                              {cfg.is_custom
                                ? `From ${formatAdCurrency(cfg.base_price_cents, cfg.currency)}`
                                : `${formatAdCurrency(cfg.base_price_cents, cfg.currency)}/${cfg.billing_unit}`}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-[#6B7280]">
                            {cfg.placement} · {cfg.pricing_model ?? "flat_rate"} · {cfg.description}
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
                <label className="mb-1 block text-xs font-medium text-[#111111]">Placement Surface *</label>
                <select value={placement} onChange={(e) => setPlacement(e.target.value as AdPlacement)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm">
                  {Object.entries(PLACEMENT_METADATA).map(([key, meta]) => (
                    <option key={key} value={key}>{meta.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">Campaign Name *</label>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Global Autumn Collection" className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
              </div>

              {!editingId && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#111111]">Start Date *</label>
                    <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#111111]">End Date *</label>
                    <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">Target Countries (e.g. Global, IN, US, UK)</label>
                <input value={targetCountry} onChange={(e) => setTargetCountry(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">Session Frequency Cap (max views / 24h)</label>
                <input type="number" min={1} max={50} value={frequencyCap} onChange={(e) => setFrequencyCap(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">Target Languages</label>
                <input value={targetLanguages} onChange={(e) => setTargetLanguages(e.target.value)} placeholder="en, hi, de" className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">Audience Interests / Categories</label>
                <input value={targetCategories} onChange={(e) => setTargetCategories(e.target.value)} placeholder="fashion, skincare, b2b" className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
              </div>

              {(selectedConfig?.is_custom || selectedConfig?.pricing_model !== "flat_rate") && !editingId && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#111111]">
                    Campaign Budget ({selectedConfig.currency}, min {formatAdCurrency(selectedConfig.min_budget_cents ?? selectedConfig.base_price_cents, selectedConfig.currency)}) *
                  </label>
                  <input type="number" min={(selectedConfig.min_budget_cents ?? 3000) / 100} value={customBudgetUsd} onChange={(e) => setCustomBudgetUsd(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">Ad Headline *</label>
                <input value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="Sponsored headline" className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#111111]">CTA Button Label</label>
                <input value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#111111]">Campaign Description</label>
                <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-[10px] border border-[#E2E5EB] p-3 text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#111111]">Destination URL (HTTPS) *</label>
                <input type="url" value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} placeholder="https://yourbrand.com/offer" className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#111111]">Upload Ad Creative (`ad-creatives`, PNG/JPG/WEBP max 5 MB)</label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-[#E2E5EB] bg-[#F5F6F8] px-4 py-2 text-xs font-medium hover:bg-[#ECEEF2]">
                    <Upload className="h-4 w-4 text-[#315CF5]" />
                    {uploadingCreative ? "Uploading..." : "Upload Creative"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const up = await uploadScopedFile(f, "ad-creatives");
                        if (up?.publicUrl) setCreativeUrl(up.publicUrl);
                      }}
                    />
                  </label>
                  <input type="url" value={creativeUrl} onChange={(e) => setCreativeUrl(e.target.value)} placeholder="Or paste HTTPS creative URL" className="h-9 flex-1 rounded-[10px] border border-[#E2E5EB] px-3 text-xs" />
                </div>
              </div>
            </div>

            {!editingId && (
              <label className="flex items-start gap-2.5 rounded-xl border border-[#E2E5EB] bg-[#F5F6F8] p-3.5 text-xs text-[#111111]">
                <input type="checkbox" checked={policyAccepted} onChange={(e) => setPolicyAccepted(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-[#CBD0D9]" />
                <span>
                  I confirm compliance with{" "}
                  <button type="button" onClick={() => setTab("policies")} className="font-semibold text-[#315CF5] underline">
                    BRANDORA Advertising Policies
                  </button>{" "}
                  and acknowledge Sponsored placement labeling.
                </span>
              </label>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <Button type="button" variant="primary" disabled={submitting} onClick={() => void handleSaveCampaign("pay")}>
                {editingId
                  ? "Save Changes"
                  : `Submit & Pay ${formatAdCurrency(liveQuote.totalCents, selectedConfig?.currency ?? "USD")}`}
              </Button>
              {!editingId && (
                <>
                  <Button type="button" variant="secondary" disabled={submitting} onClick={() => void handleSaveCampaign("review")}>
                    Submit for Review
                  </Button>
                  <Button type="button" variant="outline" disabled={submitting} onClick={() => void handleSaveCampaign("draft")}>
                    Save as Draft
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="space-y-5">
            <div className="rounded-2xl border border-[#C9A45C]/50 bg-[#FAF6EE] p-5">
              <div className="mb-3 flex items-center gap-2">
                <SponsoredBadge />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9E7935]">
                  Live {placement} Preview
                </span>
              </div>
              <div className="space-y-3 rounded-xl border border-[#E6D6B8] bg-white p-4">
                {creativeUrl && (
                  <img src={creativeUrl} alt="Creative preview" className="h-32 w-full rounded-lg border border-[#E2E5EB] object-cover" />
                )}
                <div className="flex items-center gap-2">
                  <SponsoredBadge />
                  <span className="text-xs text-[#6B7280]">
                    {brands.find((b) => b.id === brandId)?.name ?? advertiser?.company_name ?? "Your Brand"}
                  </span>
                </div>
                <h3 className="font-heading text-base font-bold text-[#111111]">
                  {headline || name || "Your Sponsored Headline"}
                </h3>
                <p className="text-xs text-[#6B7280]">
                  {description || "Your advertisement copy appears here clearly labeled Sponsored."}
                </p>
                <span className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#111111] px-3.5 py-2 text-xs font-medium text-white">
                  {ctaLabel || "Visit Official Site"}
                  <ExternalLink className="h-3 w-3" />
                </span>
              </div>
            </div>

            {!editingId && selectedConfig && (
              <div className="space-y-2.5 rounded-2xl border border-[#E2E5EB] bg-white p-5 text-sm">
                <h3 className="font-heading text-base font-bold text-[#111111]">Budget &amp; Pricing Summary</h3>
                <div className="flex justify-between text-xs text-[#6B7280]">
                  <span>Placement</span>
                  <span className="font-medium text-[#111111]">{selectedConfig.label}</span>
                </div>
                <div className="flex justify-between text-xs text-[#6B7280]">
                  <span>Pricing Model</span>
                  <span className="uppercase font-medium text-[#111111]">{liveQuote.pricingModel}</span>
                </div>
                <div className="flex justify-between text-xs text-[#6B7280]">
                  <span>Duration</span>
                  <span>{liveQuote.durationDays} days ({liveQuote.monthsBilled} cycle)</span>
                </div>
                <div className="flex justify-between border-t border-[#ECEEF2] pt-2.5 font-heading text-lg font-bold text-[#111111]">
                  <span>Budget / Total</span>
                  <span>{formatAdCurrency(liveQuote.totalCents, selectedConfig.currency)}</span>
                </div>
                <p className="text-[11px] text-[#6B7280]">
                  Applicable tax is computed server-side at checkout via your configured tax rules. No raw payment card numbers are stored by BRANDORA.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. ANALYTICS & REPORTS */}
      {tab === "analytics" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-lg font-bold text-[#111111]">Aggregated Campaign Telemetry</h2>
              <p className="text-xs text-[#6B7280]">
                Deduplicated impressions, valid clicks &amp; conversion totals (no personal customer data exposed).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input type="date" value={fromFilter} onChange={(e) => setFromFilter(e.target.value)} className="rounded-lg border border-[#E2E5EB] px-2.5 py-1.5 text-xs" />
              <input type="date" value={toFilter} onChange={(e) => setToFilter(e.target.value)} className="rounded-lg border border-[#E2E5EB] px-2.5 py-1.5 text-xs" />
              {(["7d", "30d", "90d", "all"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setFromFilter("");
                    setToFilter("");
                    setRange(r);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    range === r && !fromFilter ? "bg-[#111111] text-white" : "border border-[#E2E5EB] bg-white text-[#6B7280]"
                  }`}
                >
                  {r === "all" ? "All" : r}
                </button>
              ))}
              <a
                href={`/api/advertising/analytics?${analyticsQueryString}&format=csv`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#111111] hover:bg-[#F5F6F8]"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
              <p className="text-xs text-[#6B7280]">Eligible Impressions</p>
              <p className="mt-1 font-heading text-xl font-bold">{analytics.totals.impressions.toLocaleString()}</p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
              <p className="text-xs text-[#6B7280]">Valid Clicks</p>
              <p className="mt-1 font-heading text-xl font-bold">{analytics.totals.clicks.toLocaleString()}</p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
              <p className="text-xs text-[#6B7280]">Conversions</p>
              <p className="mt-1 font-heading text-xl font-bold">{(analytics.totals.conversions ?? 0).toLocaleString()}</p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
              <p className="text-xs text-[#6B7280]">CTR</p>
              <p className="mt-1 font-heading text-xl font-bold text-[#315CF5]">{analytics.totals.ctrPercent.toFixed(2)}%</p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
              <p className="text-xs text-[#6B7280]">Net Billed Spend</p>
              <p className="mt-1 font-heading text-xl font-bold">{formatAdCurrency(analytics.totals.totalSpentCents)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
              <h3 className="mb-4 flex items-center gap-2 font-heading text-base font-bold text-[#111111]">
                <BarChart3 className="h-4 w-4 text-[#315CF5]" />
                Placement Breakdown
              </h3>
              {analytics.byPlacement.length > 0 ? (
                <div className="space-y-3">
                  {analytics.byPlacement.map((p) => {
                    const maxImp = Math.max(1, ...analytics.byPlacement.map((x) => x.impressions));
                    const pct = Math.round((p.impressions / maxImp) * 100);
                    return (
                      <div key={p.placement} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold capitalize text-[#111111]">{p.placement}</span>
                          <span className="text-[#6B7280]">
                            {p.impressions} imp · {p.clicks} clk · {p.conversions ?? 0} conv ·{" "}
                            <strong className="text-[#315CF5]">{p.ctrPercent.toFixed(2)}% CTR</strong>
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-[#F5F6F8]">
                          <div className="h-2.5 rounded-full bg-[#315CF5]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-sm text-[#6B7280]">No placement events recorded in this date window yet.</p>
              )}
            </div>

            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
              <h3 className="mb-4 font-heading text-base font-bold text-[#111111]">Daily Delivery Trend</h3>
              {analytics.dailySeries.length > 0 ? (
                <div className="space-y-2.5">
                  {analytics.dailySeries.map((d) => (
                    <div key={d.date} className="flex items-center justify-between border-b border-[#ECEEF2] pb-2 text-xs last:border-none">
                      <span className="font-medium text-[#111111]">{d.date}</span>
                      <span className="text-[#6B7280]">
                        {d.impressions} imp · {d.clicks} clk · {d.conversions ?? 0} conv · {d.ctrPercent.toFixed(2)}% CTR
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#6B7280]">Daily trend populates automatically from valid ad events.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. BILLING, RECEIPTS & DISPUTES */}
      {tab === "payments" && (
        <div className="space-y-6">
          <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">Provider</th>
                  <th className="px-4 py-3">Total (incl. Tax)</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Invoice</th>
                </tr>
              </thead>
              <tbody>
                {payments.length > 0 ? (
                  payments.map((p) => (
                    <tr key={p.id} className="border-b border-[#ECEEF2] last:border-none">
                      <td className="px-4 py-3 font-mono text-xs font-semibold">{p.invoice_number ?? p.id.slice(0, 8)}</td>
                      <td className="px-4 py-3">{p.campaigns?.name ?? "Advertising Payment"}</td>
                      <td className="px-4 py-3 text-xs uppercase text-[#6B7280]">{p.provider ?? "stripe"}</td>
                      <td className="px-4 py-3 font-medium">{formatAdCurrency(p.amount_cents, p.currency)}</td>
                      <td className="px-4 py-3 text-xs font-semibold capitalize">{p.status}</td>
                      <td className="px-4 py-3 text-xs text-[#6B7280]">{String(p.paid_at ?? p.created_at).slice(0, 10)}</td>
                      <td className="px-4 py-3">
                        <LinkButton href={`/api/payments/invoices/${p.id}`} variant="outline" size="sm">View Invoice</LinkButton>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[#6B7280]">No advertising transactions recorded yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form onSubmit={handleSubmitComplaint} className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-6">
              <div className="flex items-center gap-2">
                <MessageSquareWarning className="h-4 w-4 text-[#D97706]" />
                <h3 className="font-heading text-base font-bold text-[#111111]">Submit Billing / Moderation Dispute</h3>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select value={compCategory} onChange={(e) => setCompCategory(e.target.value)} className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-2.5 text-xs">
                  <option value="billing">Billing / Invoice Issue</option>
                  <option value="moderation">Campaign Moderation Appeal</option>
                  <option value="traffic_quality">Traffic Quality Inquiry</option>
                  <option value="delivery">Delivery / Placement</option>
                </select>
                <select value={compCampaignId} onChange={(e) => setCompCampaignId(e.target.value)} className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-2.5 text-xs">
                  <option value="">General Account Dispute</option>
                  {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <input required value={compSubject} onChange={(e) => setCompSubject(e.target.value)} placeholder="Subject *" className="h-9 w-full rounded-lg border border-[#E2E5EB] px-3 text-xs" />
              <textarea required rows={3} value={compDetails} onChange={(e) => setCompDetails(e.target.value)} placeholder="Describe the issue..." className="w-full rounded-lg border border-[#E2E5EB] p-3 text-xs" />
              <Button type="submit" size="sm" variant="primary">Submit Dispute</Button>
            </form>

            <div className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-6">
              <h3 className="font-heading text-base font-bold text-[#111111]">Your Complaints &amp; Disputes ({complaints.length})</h3>
              {complaints.length === 0 ? (
                <p className="text-xs text-[#6B7280]">No disputes opened.</p>
              ) : (
                <div className="space-y-2.5">
                  {complaints.map((cmp) => (
                    <div key={cmp.id} className="rounded-xl border border-[#ECEEF2] p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#111111]">{cmp.subject}</span>
                        <span className="rounded-full bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-semibold uppercase">{cmp.status}</span>
                      </div>
                      <p className="mt-1 text-[#6B7280]">{cmp.details}</p>
                      {cmp.resolution_notes && (
                        <p className="mt-1 text-emerald-700">Resolution: {cmp.resolution_notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 7. POLICIES & PRIVACY */}
      {tab === "policies" && (
        <div className="space-y-6 rounded-2xl border border-[#E2E5EB] bg-white p-6">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 text-[#C9A45C]" />
            <h2 className="font-heading text-lg font-bold text-[#111111]">
              BRANDORA Advertising Terms, Privacy &amp; Governance
            </h2>
          </div>
          <p className="text-sm text-[#6B7280]">
            Every paid placement undergoes moderation against BRANDORA trust standards. Analytics retention is configured for{" "}
            <strong>{privacyNotice?.retention_days ?? 180} days</strong>, and zero personal customer data is shared with advertisers.
          </p>
          <div className="flex flex-wrap gap-3 text-xs">
            <Link href="/legal/advertising-policy" className="font-semibold text-[#315CF5] underline">Advertising Policy</Link>
            <Link href="/legal/terms-and-conditions" className="font-semibold text-[#315CF5] underline">Terms &amp; Conditions</Link>
            <Link href="/legal/privacy-policy" className="font-semibold text-[#315CF5] underline">Privacy Policy</Link>
            <Link href="/legal/cookie-policy" className="font-semibold text-[#315CF5] underline">Cookie &amp; Tracking Consent</Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {ADVERTISING_POLICIES.map((pol) => (
              <div key={pol.code} className="rounded-xl border border-[#ECEEF2] bg-[#F5F6F8] p-4">
                <h3 className="font-heading text-sm font-bold text-[#111111]">{pol.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">{pol.detail}</p>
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
