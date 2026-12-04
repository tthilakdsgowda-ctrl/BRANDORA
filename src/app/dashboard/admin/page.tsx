"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Building2,
  CreditCard,
  Download,
  FileText,
  Layers,
  Megaphone,
  Package,
  Shield,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Button, LinkButton } from "@/components/ui/Button";
import { SampleVerifiedBadge, SponsoredBadge } from "@/components/ui/Badge";
import { AdminTrustSecurityPanel } from "@/components/AdminTrustSecurityPanel";
import { AdminGrowthPanel } from "@/components/AdminGrowthPanel";
import { AdminAiControlPanel } from "@/components/AdminAiControlPanel";
import { AdminB2bPanel } from "@/components/AdminB2bPanel";
import { AdminPimPanel } from "@/components/AdminPimPanel";
import { AdminLoyaltyPanel } from "@/components/AdminLoyaltyPanel";
import { AdminCommunityPanel } from "@/components/AdminCommunityPanel";
import { AdminAdvertisingPanel } from "@/components/AdminAdvertisingPanel";
import { AdminIntelligencePanel } from "@/components/AdminIntelligencePanel";
import { formatAdCurrency } from "@/lib/advertising/config";
import {
  DEFAULT_SUBSCRIPTION_PLANS,
  type SubscriptionPlanConfig,
} from "@/lib/payments/providerRouter";

type SectionId =
  | "overview"
  | "brands"
  | "customers"
  | "products"
  | "advertising"
  | "financials"
  | "content"
  | "reports"
  | "roles"
  | "audit"
  | "growth"
  | "ai"
  | "b2b"
  | "pim"
  | "loyalty"
  | "community"
  | "intelligence"
  | "security";

interface PendingConfirmAction {
  title: string;
  description: string;
  requireReason: boolean;
  confirmLabel: string;
  onConfirm: (reason: string) => Promise<void>;
}

interface OverviewPayload {
  adminRole?: string;
  permissions?: string[];
  kpis?: {
    totalCustomers: number;
    totalBrands: number;
    verifiedBrands: number;
    pendingApprovals: number;
    totalProducts: number;
    activeAdvertisements: number;
    activeSubscriptions: number;
    totalRevenueCents: number | null;
  };
  chartSeries?: { date: string; events: number; revenueCents: number }[];
  pendingVerifications?: {
    id: string;
    business_registration_number: string;
    official_domain: string;
    brands?: { name?: string };
  }[];
  campaigns?: {
    id: string;
    name: string;
    format_key: AdFormatKey;
    budget_cents: number;
    currency: string;
    start_date: string;
    end_date: string;
    campaign_status: string;
    approval_status: string;
    payment_status: string;
    brands?: { name?: string };
    metrics?: { impressions: number; clicks: number; ctrPercent: number };
  }[];
  pricingConfigs?: AdPricingConfig[];
}

export default function AdminDashboardPage() {
  const { user, configured, loading: authLoading } = useAuth();
  const [section, setSection] = useState<SectionId>("overview");
  const [notice, setNotice] = useState<{ type: "info" | "error"; text: string } | null>(null);
  const [confirmModal, setConfirmModal] = useState<PendingConfirmAction | null>(null);
  const [confirmReason, setConfirmReason] = useState("");
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Overview state
  const [overviewRange, setOverviewRange] = useState("30d");
  const [overview, setOverview] = useState<OverviewPayload>({});

  // Brands directory state
  const [brandQuery, setBrandQuery] = useState("");
  const [brandStatus, setBrandStatus] = useState("All");
  const [brandPage, setBrandPage] = useState(1);
  const [brandsData, setBrandsData] = useState<{
    brands: {
      id: string;
      name: string;
      country: string;
      official_url: string;
      approval_status: string;
      is_verified: boolean;
      subscriptions?: { plan: string; status: string }[];
      activityHistory?: { id: string; action: string; reason?: string | null; created_at: string }[];
    }[];
    pagination: { page: number; totalPages: number; total: number };
  }>({ brands: [], pagination: { page: 1, totalPages: 1, total: 0 } });

  // Customers state
  const [custQuery, setCustQuery] = useState("");
  const [custStatus, setCustStatus] = useState("All");
  const [custPage, setCustPage] = useState(1);
  const [customersData, setCustomersData] = useState<{
    customers: {
      id: string;
      full_name: string;
      masked_email: string;
      account_status: string;
      suspension_reason?: string | null;
      deletion_requested_at?: string | null;
      region: string;
      created_at: string;
    }[];
    reports: { id: string; target_id: string; reason: string; details: string; status: string }[];
    pagination: { page: number; totalPages: number; total: number };
  }>({ customers: [], reports: [], pagination: { page: 1, totalPages: 1, total: 0 } });

  // Products moderation state
  const [prodQuery, setProdQuery] = useState("");
  const [prodStatus, setProdStatus] = useState("All");
  const [prodPage, setProdPage] = useState(1);
  const [productsData, setProductsData] = useState<{
    products: {
      id: string;
      title: string;
      price_cents: number;
      currency: string;
      listing_status: string;
      isPotentialDuplicate?: boolean;
      brands?: { name?: string };
      categories?: { name?: string };
    }[];
    reports: { id: string; target_id: string; reason: string; details: string; status: string }[];
    pagination: { page: number; totalPages: number; total: number };
  }>({ products: [], reports: [], pagination: { page: 1, totalPages: 1, total: 0 } });

  // Financials state
  const [finPeriod, setFinPeriod] = useState("monthly");
  const [financials, setFinancials] = useState<{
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
    transactions: {
      id: string;
      amount_cents: number;
      currency: string;
      payment_type: string;
      status: string;
      provider?: string;
      invoice_number?: string | null;
      created_at: string;
    }[];
    subscriptions: {
      id: string;
      brand_id: string;
      plan: string;
      status: string;
      billing_cycle: string;
      brands?: { name?: string } | null;
    }[];
    plans: SubscriptionPlanConfig[];
  }>({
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
  });

  // Plan edit drafts
  const [planDrafts, setPlanDrafts] = useState<
    Record<string, { monthlyDollars: string; annualDollars: string; productLimit: string }>
  >({});
  const [taxDraft, setTaxDraft] = useState({
    businessName: "BRANDORA Global Inc.",
    taxName: "Tax",
    defaultTaxRatePercent: "0",
    taxIdValue: "",
  });

  // Content management state
  const [contentData, setContentData] = useState<{
    categories: { id: string; name: string; slug: string; parent_id?: string | null; is_active?: boolean }[];
    contentItems: { id: string; content_type: string; title: string; subtitle: string; is_active: boolean }[];
    approvedBrands: { id: string; name: string; country: string; is_trending: boolean }[];
    publishedProducts: { id: string; title: string; is_trending: boolean }[];
  }>({ categories: [], contentItems: [], approvedBrands: [], publishedProducts: [] });
  const [newCatName, setNewCatName] = useState("");
  const [newCatParentId, setNewCatParentId] = useState("");
  const [newContentType, setNewContentType] = useState("banner");
  const [newContentTitle, setNewContentTitle] = useState("");
  const [newContentSubtitle, setNewContentSubtitle] = useState("");

  // Reports export date range
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");

  // Roles management state (Super Admin only)
  const [rolesData, setRolesData] = useState<{
    admins: { id: string; email: string; full_name: string; admin_role: string | null; account_status: string }[];
    roleMatrix: { roleKey: string; label: string; permissions: string[] }[];
  }>({ admins: [], roleMatrix: [] });
  const [roleTargetEmail, setRoleTargetEmail] = useState("");
  const [roleSelection, setRoleSelection] = useState("moderator");

  // Activity Log state
  const [auditPage, setAuditPage] = useState(1);
  const [auditFilter, setAuditFilter] = useState("");
  const [auditData, setAuditData] = useState<{
    logs: {
      id: string;
      action: string;
      entity_type: string;
      previous_value?: Record<string, unknown> | null;
      new_value?: Record<string, unknown> | null;
      reason?: string | null;
      created_at: string;
      profiles?: { email?: string; admin_role?: string | null } | null;
    }[];
    pagination: { page: number; totalPages: number; total: number };
  }>({ logs: [], pagination: { page: 1, totalPages: 1, total: 0 } });

  const openConfirm = (cfg: PendingConfirmAction) => {
    setConfirmReason("");
    setConfirmModal(cfg);
  };

  const executeConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmModal) return;
    if (confirmModal.requireReason && confirmReason.trim().length < 3) {
      setNotice({ type: "error", text: "Please enter a reason (min 3 characters)." });
      return;
    }
    setConfirmBusy(true);
    try {
      await confirmModal.onConfirm(confirmReason.trim());
      setConfirmModal(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const loadOverview = useCallback(async () => {
    if (!configured || !user) return;
    const res = await fetch(`/api/admin/overview?range=${overviewRange}`);
    const json = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: json.error ?? "Administrator access required." });
      return;
    }
    setOverview(json);
  }, [configured, user, overviewRange]);

  const loadBrands = useCallback(async () => {
    if (!configured || !user) return;
    const qs = new URLSearchParams({
      page: String(brandPage),
      limit: "10",
      status: brandStatus,
      q: brandQuery,
    });
    const res = await fetch(`/api/admin/brands?${qs.toString()}`);
    if (res.ok) setBrandsData(await res.json());
  }, [configured, user, brandPage, brandStatus, brandQuery]);

  const loadCustomers = useCallback(async () => {
    if (!configured || !user) return;
    const qs = new URLSearchParams({
      page: String(custPage),
      limit: "10",
      status: custStatus,
      q: custQuery,
    });
    const res = await fetch(`/api/admin/customers?${qs.toString()}`);
    if (res.ok) setCustomersData(await res.json());
  }, [configured, user, custPage, custStatus, custQuery]);

  const loadProducts = useCallback(async () => {
    if (!configured || !user) return;
    const qs = new URLSearchParams({
      page: String(prodPage),
      limit: "10",
      status: prodStatus,
      q: prodQuery,
    });
    const res = await fetch(`/api/admin/products?${qs.toString()}`);
    if (res.ok) setProductsData(await res.json());
  }, [configured, user, prodPage, prodStatus, prodQuery]);

  const loadFinancials = useCallback(async () => {
    if (!configured || !user) return;
    const res = await fetch(`/api/admin/financials?period=${finPeriod}`);
    if (res.ok) {
      const fJson = await res.json();
      setFinancials(fJson);
      const pDrafts: Record<string, { monthlyDollars: string; annualDollars: string; productLimit: string }> = {};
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
          defaultTaxRatePercent: String((fJson.taxSettings.default_tax_rate_bps ?? 0) / 100),
          taxIdValue: fJson.taxSettings.tax_id_value ?? "",
        });
      }
    }
  }, [configured, user, finPeriod]);

  const loadContent = useCallback(async () => {
    if (!configured || !user) return;
    const res = await fetch("/api/admin/content");
    if (res.ok) setContentData(await res.json());
  }, [configured, user]);

  const loadRoles = useCallback(async () => {
    if (!configured || !user) return;
    const res = await fetch("/api/admin/roles");
    if (res.ok) setRolesData(await res.json());
  }, [configured, user]);

  const loadAuditLogs = useCallback(async () => {
    if (!configured || !user) return;
    const qs = new URLSearchParams({
      page: String(auditPage),
      limit: "15",
      action: auditFilter,
    });
    const res = await fetch(`/api/admin/audit-logs?${qs.toString()}`);
    if (res.ok) setAuditData(await res.json());
  }, [configured, user, auditPage, auditFilter]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (section === "brands") loadBrands();
    else if (section === "customers") loadCustomers();
    else if (section === "products") loadProducts();
    else if (section === "financials") loadFinancials();
    else if (section === "content") loadContent();
    else if (section === "roles") loadRoles();
    else if (section === "audit") loadAuditLogs();
  }, [
    section,
    loadBrands,
    loadCustomers,
    loadProducts,
    loadFinancials,
    loadContent,
    loadRoles,
    loadAuditLogs,
  ]);

  const navItems: { id: SectionId; label: string; icon: React.ReactNode }[] = [
    { id: "overview", label: "Overview", icon: <BarChart3 className="h-4 w-4" /> },
    { id: "brands", label: "Brand Management", icon: <Building2 className="h-4 w-4" /> },
    { id: "customers", label: "Customers", icon: <Users className="h-4 w-4" /> },
    { id: "products", label: "Product Moderation", icon: <Package className="h-4 w-4" /> },
    { id: "advertising", label: "Advertising", icon: <Megaphone className="h-4 w-4" /> },
    { id: "financials", label: "Financials & Plans", icon: <CreditCard className="h-4 w-4" /> },
    { id: "content", label: "Content & Categories", icon: <Layers className="h-4 w-4" /> },
    { id: "reports", label: "CSV Reports", icon: <FileText className="h-4 w-4" /> },
    { id: "roles", label: "Admin Roles", icon: <Shield className="h-4 w-4" /> },
    { id: "audit", label: "Activity Log", icon: <Activity className="h-4 w-4" /> },
    { id: "growth", label: "Growth & Marketing", icon: <BarChart3 className="h-4 w-4" /> },
    { id: "ai", label: "AI Intelligence", icon: <Activity className="h-4 w-4" /> },
    { id: "b2b", label: "Business Network", icon: <Building2 className="h-4 w-4" /> },
    { id: "pim", label: "PIM Catalog Ops", icon: <Package className="h-4 w-4" /> },
    { id: "loyalty", label: "Loyalty & Retention", icon: <Shield className="h-4 w-4" /> },
    { id: "community", label: "Community Moderation", icon: <Users className="h-4 w-4" /> },
    { id: "intelligence", label: "Platform Intelligence", icon: <BarChart3 className="h-4 w-4" /> },
    { id: "security", label: "Trust, Legal & Security", icon: <ShieldCheck className="h-4 w-4" /> },
  ];

  const apiMutate = async (url: string, method: string, bodyObj?: unknown, after?: () => Promise<void>) => {
    const res = await fetch(url, {
      method,
      headers: bodyObj ? { "Content-Type": "application/json" } : undefined,
      body: bodyObj ? JSON.stringify(bodyObj) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice({ type: "error", text: json.error ?? "Operation failed." });
      return false;
    }
    setNotice({ type: "info", text: "Action recorded and saved." });
    if (after) await after();
    await loadOverview();
    return true;
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E5EB] pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#315CF5]">
            BRANDORA Governance Platform
          </p>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-[#111111]">
            Admin Control Center
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SampleVerifiedBadge
            label={
              overview.adminRole
                ? `Role: ${overview.adminRole.replace("_", " ").toUpperCase()}`
                : "Server RBAC Enforced"
            }
          />
          <LinkButton href="/dashboard/advertising" variant="outline" size="sm">
            Ad Console →
          </LinkButton>
          <LinkButton href="/dashboard/affiliate" variant="outline" size="sm">
            Affiliate Console →
          </LinkButton>
        </div>
      </div>

      {!authLoading && (!configured || !user) && (
        <div className="mb-6 rounded-2xl border border-[#C9A45C]/45 bg-[#FAF6EE] p-5 text-sm text-[#6B532B]">
          Sign in with an active administrator account (Supabase configured) to manage platform operations.
        </div>
      )}

      {notice && (
        <div
          role="status"
          className={`mb-5 rounded-xl border px-4 py-3 text-xs font-medium ${
            notice.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-[#C9A45C]/45 bg-[#FAF6EE] text-[#6B532B]"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_1fr]">
        {/* Sidebar Navigation */}
        <aside className="rounded-2xl border border-[#E2E5EB] bg-white p-3 h-fit">
          <nav aria-label="Admin sections" className="flex flex-row gap-1 overflow-x-auto lg:flex-col">
            {navItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#111111] text-white"
                      : "text-[#6B7280] hover:bg-[#F5F6F8] hover:text-[#111111]"
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Workspace */}
        <main className="min-w-0 space-y-6">
          {/* 1. OVERVIEW */}
          {section === "overview" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-heading text-lg font-bold text-[#111111]">
                  Real-Time Platform Telemetry
                </h2>
                <div className="flex gap-1.5">
                  {(["7d", "30d", "90d", "all"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setOverviewRange(r)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                        overviewRange === r
                          ? "bg-[#111111] text-white"
                          : "border border-[#E2E5EB] bg-white text-[#6B7280]"
                      }`}
                    >
                      {r === "all" ? "All Time" : r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  { label: "Total Customers", val: overview.kpis?.totalCustomers ?? 0 },
                  { label: "Total Brands", val: overview.kpis?.totalBrands ?? 0 },
                  { label: "Verified Brands", val: overview.kpis?.verifiedBrands ?? 0 },
                  { label: "Pending Approvals", val: overview.kpis?.pendingApprovals ?? 0 },
                  { label: "Total Products", val: overview.kpis?.totalProducts ?? 0 },
                  { label: "Active Ads", val: overview.kpis?.activeAdvertisements ?? 0 },
                  { label: "Active Subscriptions", val: overview.kpis?.activeSubscriptions ?? 0 },
                  {
                    label: "Total Recorded Revenue",
                    val:
                      overview.kpis?.totalRevenueCents === null ||
                      overview.kpis?.totalRevenueCents === undefined
                        ? "Restricted"
                        : formatAdCurrency(overview.kpis.totalRevenueCents),
                  },
                ].map((kpi) => (
                  <div key={kpi.label} className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
                    <p className="text-[11px] font-medium text-[#6B7280]">{kpi.label}</p>
                    <p className="mt-1 font-heading text-2xl font-bold text-[#111111]">
                      {kpi.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
                <h3 className="mb-4 font-heading text-base font-bold text-[#111111]">
                  Daily Platform Activity &amp; Revenue Trend
                </h3>
                {(overview.chartSeries ?? []).length > 0 ? (
                  <div className="space-y-2.5">
                    {(overview.chartSeries ?? []).map((row) => {
                      const maxEv = Math.max(
                        1,
                        ...(overview.chartSeries ?? []).map((x) => x.events)
                      );
                      const pct = Math.max(4, Math.round((row.events / maxEv) * 100));
                      return (
                        <div key={row.date} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-mono">{row.date}</span>
                            <span className="text-[#6B7280]">
                              {row.events} events · {formatAdCurrency(row.revenueCents)}
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#F5F6F8]">
                            <div
                              className="h-2 rounded-full bg-[#315CF5]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-[#6B7280]">
                    No database activity events recorded in this date window yet.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 2. BRAND MANAGEMENT */}
          {section === "brands" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3 rounded-2xl border border-[#E2E5EB] bg-white p-4">
                <input
                  value={brandQuery}
                  onChange={(e) => {
                    setBrandQuery(e.target.value);
                    setBrandPage(1);
                  }}
                  placeholder="Search brands by name, country, email..."
                  className="h-9 flex-1 rounded-lg border border-[#E2E5EB] px-3 text-xs"
                />
                <select
                  value={brandStatus}
                  onChange={(e) => {
                    setBrandStatus(e.target.value);
                    setBrandPage(1);
                  }}
                  className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-3 text-xs"
                >
                  <option value="All">Status: All</option>
                  <option value="submitted">Submitted</option>
                  <option value="under_review">Under Review</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      <th className="px-4 py-3">Brand &amp; Activity</th>
                      <th className="px-4 py-3">Country / URL</th>
                      <th className="px-4 py-3">Subscription</th>
                      <th className="px-4 py-3">Status &amp; Verified</th>
                      <th className="px-4 py-3">Moderation Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {brandsData.brands.map((b) => (
                      <tr key={b.id} className="border-b border-[#ECEEF2] last:border-none">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-sm text-[#111111]">{b.name}</div>
                          {(b.activityHistory ?? []).slice(0, 2).map((h) => (
                            <div key={h.id} className="text-[11px] text-[#6B7280]">
                              {h.action} {h.reason ? `(${h.reason})` : ""}
                            </div>
                          ))}
                        </td>
                        <td className="px-4 py-3 text-[#6B7280]">
                          <div>{b.country}</div>
                          <div className="truncate max-w-[180px]">{b.official_url}</div>
                        </td>
                        <td className="px-4 py-3 uppercase">
                          {b.subscriptions?.[0]?.plan ?? "free"} ({b.subscriptions?.[0]?.status ?? "active"})
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold capitalize">{b.approval_status}</div>
                          <div className="text-[#315CF5]">{b.is_verified ? "Verified ✓" : "Unverified"}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => apiMutate("/api/admin/brands", "PATCH", { brandId: b.id, action: "approve" }, loadBrands)}
                            >
                              Approve
                            </Button>
                            {b.approval_status === "approved" && !b.is_verified && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => apiMutate("/api/admin/brands", "PATCH", { brandId: b.id, action: "verify" }, loadBrands)}
                              >
                                Verify
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                openConfirm({
                                  title: `Reject "${b.name}"`,
                                  description: "Provide a clear moderation reason sent to the brand owner.",
                                  requireReason: true,
                                  confirmLabel: "Confirm Rejection",
                                  onConfirm: async (reason) => {
                                    await apiMutate("/api/admin/brands", "PATCH", { brandId: b.id, action: "reject", reason }, loadBrands);
                                  },
                                })
                              }
                            >
                              Reject
                            </Button>
                            {b.approval_status !== "suspended" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  openConfirm({
                                    title: `Suspend "${b.name}"`,
                                    description: "Suspending removes public visibility and revokes verified badge.",
                                    requireReason: true,
                                    confirmLabel: "Confirm Suspend",
                                    onConfirm: async (reason) => {
                                      await apiMutate("/api/admin/brands", "PATCH", { brandId: b.id, action: "suspend", reason }, loadBrands);
                                    },
                                  })
                                }
                              >
                                Suspend
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => apiMutate("/api/admin/brands", "PATCH", { brandId: b.id, action: "restore" }, loadBrands)}
                              >
                                Restore
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {brandsData.brands.length === 0 && (
                      <tr><td colSpan={5} className="px-4 py-8 text-center text-[#6B7280]">No brands match your query.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between text-xs text-[#6B7280]">
                <span>Page {brandsData.pagination.page} of {brandsData.pagination.totalPages}</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={brandPage <= 1} onClick={() => setBrandPage((p) => p - 1)}>Prev</Button>
                  <Button size="sm" variant="outline" disabled={brandPage >= brandsData.pagination.totalPages} onClick={() => setBrandPage((p) => p + 1)}>Next</Button>
                </div>
              </div>
            </div>
          )}

          {/* 3. CUSTOMER MANAGEMENT */}
          {section === "customers" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3 rounded-2xl border border-[#E2E5EB] bg-white p-4">
                <input
                  value={custQuery}
                  onChange={(e) => {
                    setCustQuery(e.target.value);
                    setCustPage(1);
                  }}
                  placeholder="Search customers (PII protected in table)..."
                  className="h-9 flex-1 rounded-lg border border-[#E2E5EB] px-3 text-xs"
                />
                <select
                  value={custStatus}
                  onChange={(e) => {
                    setCustStatus(e.target.value);
                    setCustPage(1);
                  }}
                  className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-3 text-xs"
                >
                  <option value="All">Status: All</option>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="deletion_requested">Deletion Requested</option>
                  <option value="deleted">Deleted</option>
                </select>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Masked Email</th>
                      <th className="px-4 py-3">Region</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Support Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customersData.customers.map((c) => (
                      <tr key={c.id} className="border-b border-[#ECEEF2] last:border-none">
                        <td className="px-4 py-3 font-semibold">{c.full_name || "Customer"}</td>
                        <td className="px-4 py-3 font-mono text-[#6B7280]">{c.masked_email}</td>
                        <td className="px-4 py-3">{c.region}</td>
                        <td className="px-4 py-3 capitalize font-medium">{c.account_status.replace("_", " ")}</td>
                        <td className="flex flex-wrap gap-1.5 px-4 py-3">
                          {c.account_status !== "suspended" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                openConfirm({
                                  title: `Suspend Customer Account`,
                                  description: "Provide a clear Trust & Safety reason for suspension.",
                                  requireReason: true,
                                  confirmLabel: "Suspend Account",
                                  onConfirm: async (reason) => {
                                    await apiMutate("/api/admin/customers", "PATCH", { customerId: c.id, action: "suspend", reason }, loadCustomers);
                                  },
                                })
                              }
                            >
                              Suspend
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => apiMutate("/api/admin/customers", "PATCH", { customerId: c.id, action: "restore" }, loadCustomers)}
                            >
                              Restore
                            </Button>
                          )}
                          {c.account_status === "deletion_requested" && (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() =>
                                openConfirm({
                                  title: "Approve Account Deletion Request",
                                  description: "Anonymizes personal profile details permanently.",
                                  requireReason: true,
                                  confirmLabel: "Confirm Deletion",
                                  onConfirm: async (reason) => {
                                    await apiMutate("/api/admin/customers", "PATCH", { customerId: c.id, action: "approve_deletion", reason }, loadCustomers);
                                  },
                                })
                              }
                            >
                              Process Deletion
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {customersData.customers.length === 0 && (
                      <tr><td colSpan={5} className="px-4 py-8 text-center text-[#6B7280]">No customer accounts found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {customersData.reports.length > 0 && (
                <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-3">
                  <h3 className="font-heading text-sm font-bold text-[#111111]">
                    Reported Customer Accounts ({customersData.reports.length})
                  </h3>
                  {customersData.reports.map((rep) => (
                    <div key={rep.id} className="flex items-center justify-between gap-3 border-b border-[#ECEEF2] pb-2 text-xs">
                      <span>{rep.reason}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => apiMutate("/api/admin/customers", "PATCH", { customerId: rep.target_id, action: "resolve_report", reportId: rep.id }, loadCustomers)}
                      >
                        Resolve Report
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 4. PRODUCT MODERATION */}
          {section === "products" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3 rounded-2xl border border-[#E2E5EB] bg-white p-4">
                <input
                  value={prodQuery}
                  onChange={(e) => {
                    setProdQuery(e.target.value);
                    setProdPage(1);
                  }}
                  placeholder="Search products by title..."
                  className="h-9 flex-1 rounded-lg border border-[#E2E5EB] px-3 text-xs"
                />
                <select
                  value={prodStatus}
                  onChange={(e) => {
                    setProdStatus(e.target.value);
                    setProdPage(1);
                  }}
                  className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-3 text-xs"
                >
                  <option value="All">Status: All</option>
                  <option value="pending">Pending</option>
                  <option value="published">Published</option>
                  <option value="rejected">Rejected</option>
                  <option value="draft">Draft</option>
                </select>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Brand / Category</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Moderation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productsData.products.map((p) => (
                      <tr key={p.id} className="border-b border-[#ECEEF2] last:border-none">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-sm text-[#111111]">{p.title}</div>
                          {p.isPotentialDuplicate && (
                            <span className="mt-0.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Potential Duplicate Title
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[#6B7280]">
                          {p.brands?.name ?? "Brand"} · {p.categories?.name ?? "Category"}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {formatAdCurrency(p.price_cents, p.currency)}
                        </td>
                        <td className="px-4 py-3 capitalize font-medium">{p.listing_status}</td>
                        <td className="flex flex-wrap gap-1.5 px-4 py-3">
                          <Button size="sm" variant="primary" onClick={() => apiMutate("/api/admin/products", "PATCH", { productId: p.id, action: "approve" }, loadProducts)}>
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              openConfirm({
                                title: `Reject "${p.title}"`,
                                description: "Provide rejection reason for the brand owner.",
                                requireReason: true,
                                confirmLabel: "Reject Product",
                                onConfirm: async (reason) => {
                                  await apiMutate("/api/admin/products", "PATCH", { productId: p.id, action: "reject", reason }, loadProducts);
                                },
                              })
                            }
                          >
                            Reject
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              openConfirm({
                                title: `Remove "${p.title}"`,
                                description: "Permanently deletes this listing and snapshots it in the audit log.",
                                requireReason: true,
                                confirmLabel: "Remove Product",
                                onConfirm: async (reason) => {
                                  await apiMutate(
                                    `/api/admin/products?productId=${encodeURIComponent(p.id)}&reason=${encodeURIComponent(reason)}`,
                                    "DELETE",
                                    undefined,
                                    loadProducts
                                  );
                                },
                              })
                            }
                          >
                            Remove
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {productsData.products.length === 0 && (
                      <tr><td colSpan={5} className="px-4 py-8 text-center text-[#6B7280]">No products match your query.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5. ADVERTISING MANAGEMENT (PHASE 22 CONTROL CENTER) */}
          {section === "advertising" && (
            <AdminAdvertisingPanel onNotice={setNotice} />
          )}

          {/* 6. FINANCIALS & PLANS */}
          {section === "financials" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-heading text-lg font-bold text-[#111111]">
                  Financial Control &amp; Transactions
                </h2>
                <div className="flex gap-1.5">
                  {(["daily", "weekly", "monthly", "yearly", "all"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setFinPeriod(p)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize ${
                        finPeriod === p ? "bg-[#111111] text-white" : "border border-[#E2E5EB] bg-white text-[#6B7280]"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
                {[
                  { l: "Total Revenue", v: formatAdCurrency(financials.metrics.totalRevenueCents) },
                  { l: "Subscription Rev", v: formatAdCurrency(financials.metrics.subscriptionRevenueCents) },
                  { l: "Advertising Rev", v: formatAdCurrency(financials.metrics.advertisingRevenueCents) },
                  { l: "Affiliate Rev", v: formatAdCurrency(financials.metrics.affiliateRevenueCents) },
                  { l: "Refunded", v: `${financials.metrics.refundsCount} (${formatAdCurrency(financials.metrics.refundedTotalCents)})` },
                ].map((c) => (
                  <div key={c.l} className="rounded-2xl border border-[#E2E5EB] bg-white p-4">
                    <p className="text-[11px] text-[#6B7280]">{c.l}</p>
                    <p className="mt-1 font-heading text-lg font-bold">{c.v}</p>
                  </div>
                ))}
              </div>

              {/* Subscription Plan Pricing & Tax */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-3">
                  <h3 className="font-heading text-sm font-bold">Subscription Plan Pricing</h3>
                  {financials.plans.map((pl) => {
                    const d = planDrafts[pl.plan_key] ?? {
                      monthlyDollars: String(Math.round(pl.monthly_price_cents / 100)),
                      annualDollars: String(Math.round(pl.annual_price_cents / 100)),
                      productLimit: String(pl.product_limit),
                    };
                    return (
                      <div key={pl.plan_key} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEEF2] pb-2 text-xs">
                        <span className="font-semibold w-20">{pl.name}</span>
                        <input
                          type="number"
                          value={d.monthlyDollars}
                          onChange={(e) => setPlanDrafts((prev) => ({ ...prev, [pl.plan_key]: { ...d, monthlyDollars: e.target.value } }))}
                          className="h-8 w-20 rounded border border-[#E2E5EB] px-2"
                        />
                        <input
                          type="number"
                          value={d.productLimit}
                          onChange={(e) => setPlanDrafts((prev) => ({ ...prev, [pl.plan_key]: { ...d, productLimit: e.target.value } }))}
                          className="h-8 w-20 rounded border border-[#E2E5EB] px-2"
                        />
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => apiMutate("/api/subscriptions/plans", "PATCH", { planKey: pl.plan_key, monthlyPriceDollars: Number(d.monthlyDollars), productLimit: Number(d.productLimit) }, loadFinancials)}
                        >
                          Save
                        </Button>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-3">
                  <h3 className="font-heading text-sm font-bold">Tax &amp; Invoice Configuration</h3>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <input
                      value={taxDraft.businessName}
                      onChange={(e) => setTaxDraft({ ...taxDraft, businessName: e.target.value })}
                      placeholder="Business Name"
                      className="h-9 rounded-lg border border-[#E2E5EB] px-2.5"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={taxDraft.defaultTaxRatePercent}
                      onChange={(e) => setTaxDraft({ ...taxDraft, defaultTaxRatePercent: e.target.value })}
                      placeholder="Tax %"
                      className="h-9 rounded-lg border border-[#E2E5EB] px-2.5"
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => apiMutate("/api/subscriptions/plans", "PATCH", { target: "tax", businessName: taxDraft.businessName, defaultTaxRatePercent: Number(taxDraft.defaultTaxRatePercent) }, loadFinancials)}
                  >
                    Save Tax Config
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                      <th className="px-4 py-3">Invoice</th>
                      <th className="px-4 py-3">Purpose / Provider</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {financials.transactions.map((tx) => (
                      <tr key={tx.id} className="border-b border-[#ECEEF2] last:border-none">
                        <td className="px-4 py-3 font-mono font-semibold">{tx.invoice_number ?? tx.id.slice(0, 8)}</td>
                        <td className="px-4 py-3 capitalize">{tx.payment_type} ({tx.provider ?? "stripe"})</td>
                        <td className="px-4 py-3 font-medium">{formatAdCurrency(tx.amount_cents, tx.currency)}</td>
                        <td className="px-4 py-3 capitalize font-semibold">{tx.status}</td>
                        <td className="flex flex-wrap gap-2 px-4 py-3">
                          <LinkButton href={`/api/payments/invoices/${tx.id}`} variant="outline" size="sm">
                            Invoice
                          </LinkButton>
                          {tx.status === "succeeded" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                openConfirm({
                                  title: `Issue Refund (${tx.invoice_number ?? tx.id.slice(0, 8)})`,
                                  description: "Triggers provider refund (Stripe/Razorpay) and creates an audit entry.",
                                  requireReason: true,
                                  confirmLabel: "Process Refund",
                                  onConfirm: async (reason) => {
                                    await apiMutate("/api/payments/refund", "POST", { paymentId: tx.id, reason }, loadFinancials);
                                  },
                                })
                              }
                            >
                              Refund
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {financials.transactions.length === 0 && (
                      <tr><td colSpan={5} className="px-4 py-8 text-center text-[#6B7280]">No transactions in this period.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 7. CONTENT & CATEGORIES MANAGEMENT */}
          {section === "content" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-4">
                  <h3 className="font-heading text-base font-bold">Categories &amp; Subcategories</h3>
                  <div className="flex flex-wrap gap-2">
                    <input
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="New category / subcategory name"
                      className="h-9 flex-1 rounded-lg border border-[#E2E5EB] px-3 text-xs"
                    />
                    <select
                      value={newCatParentId}
                      onChange={(e) => setNewCatParentId(e.target.value)}
                      className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-2 text-xs"
                    >
                      <option value="">Top-Level Category</option>
                      {contentData.categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>Sub of: {cat.name}</option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() =>
                        apiMutate("/api/admin/content", "POST", { kind: "category", name: newCatName, parentId: newCatParentId || null }, async () => {
                          setNewCatName("");
                          await loadContent();
                        })
                      }
                    >
                      Add
                    </Button>
                  </div>
                  <div className="max-h-60 overflow-y-auto space-y-2 text-xs">
                    {contentData.categories.map((cat) => (
                      <div key={cat.id} className="flex items-center justify-between border-b border-[#ECEEF2] pb-1.5">
                        <span>{cat.name} {cat.parent_id ? "(Subcategory)" : ""}</span>
                        <span className="text-[#6B7280]">{cat.slug}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-4">
                  <h3 className="font-heading text-base font-bold">Banners, Countries, Collections &amp; Editorial</h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <select
                      value={newContentType}
                      onChange={(e) => setNewContentType(e.target.value)}
                      className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-2 text-xs"
                    >
                      <option value="banner">Homepage Banner</option>
                      <option value="country">Featured Country</option>
                      <option value="featured_brand">Featured Brand Slot</option>
                      <option value="collection">Brand Collection</option>
                      <option value="editorial">Editorial Content</option>
                    </select>
                    <input
                      value={newContentTitle}
                      onChange={(e) => setNewContentTitle(e.target.value)}
                      placeholder="Title *"
                      className="h-9 rounded-lg border border-[#E2E5EB] px-3 text-xs"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={newContentSubtitle}
                      onChange={(e) => setNewContentSubtitle(e.target.value)}
                      placeholder="Subtitle / Country Code / Notes"
                      className="h-9 flex-1 rounded-lg border border-[#E2E5EB] px-3 text-xs"
                    />
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() =>
                        apiMutate("/api/admin/content", "POST", { kind: "content", contentType: newContentType, title: newContentTitle, subtitle: newContentSubtitle }, async () => {
                          setNewContentTitle("");
                          setNewContentSubtitle("");
                          await loadContent();
                        })
                      }
                    >
                      Publish Item
                    </Button>
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-2 text-xs">
                    {contentData.contentItems.map((ci) => (
                      <div key={ci.id} className="flex items-center justify-between gap-2 border-b border-[#ECEEF2] pb-1.5">
                        <div>
                          <span className="font-semibold uppercase text-[#315CF5] mr-2">[{ci.content_type}]</span>
                          <span>{ci.title}</span>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => apiMutate(`/api/admin/content?id=${encodeURIComponent(ci.id)}`, "DELETE", undefined, loadContent)}
                        >
                          Remove
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-2">
                  <h3 className="font-heading text-sm font-bold">Trending Brands Control</h3>
                  {contentData.approvedBrands.slice(0, 8).map((b) => (
                    <div key={b.id} className="flex items-center justify-between text-xs border-b border-[#ECEEF2] pb-1.5">
                      <span>{b.name} ({b.country})</span>
                      <Button
                        size="sm"
                        variant={b.is_trending ? "primary" : "outline"}
                        onClick={() => apiMutate("/api/admin/content", "PATCH", { kind: "toggle_brand_trending", id: b.id, isTrending: !b.is_trending }, loadContent)}
                      >
                        {b.is_trending ? "Trending ✓" : "Mark Trending"}
                      </Button>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-2">
                  <h3 className="font-heading text-sm font-bold">Trending Products Control</h3>
                  {contentData.publishedProducts.slice(0, 8).map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-xs border-b border-[#ECEEF2] pb-1.5">
                      <span>{p.title}</span>
                      <Button
                        size="sm"
                        variant={p.is_trending ? "primary" : "outline"}
                        onClick={() => apiMutate("/api/admin/content", "PATCH", { kind: "toggle_product_trending", id: p.id, isTrending: !p.is_trending }, loadContent)}
                      >
                        {p.is_trending ? "Trending ✓" : "Mark Trending"}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 8. CSV REPORTING SYSTEM */}
          {section === "reports" && (
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-heading text-lg font-bold text-[#111111]">
                    Downloadable CSV Reports
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Every export checks role permissions, masks customer PII, and writes an audit trail record.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <input type="date" value={reportFrom} onChange={(e) => setReportFrom(e.target.value)} className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
                  <input type="date" value={reportTo} onChange={(e) => setReportTo(e.target.value)} className="h-9 rounded-lg border border-[#E2E5EB] px-2.5" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { key: "customers", label: "Customers Report" },
                  { key: "brands", label: "Brands Directory Report" },
                  { key: "verifications", label: "Verification Requests Report" },
                  { key: "products", label: "Products Catalog Report" },
                  { key: "advertisements", label: "Advertisements & Campaigns" },
                  { key: "payments", label: "Payments Transactions CSV" },
                  { key: "subscriptions", label: "Subscriptions CSV" },
                  { key: "revenue", label: "Confirmed Revenue CSV" },
                  { key: "affiliate", label: "Affiliate / Outbound Clicks" },
                ].map((rep) => {
                  const qs = new URLSearchParams({ type: rep.key });
                  if (reportFrom) qs.set("from", reportFrom);
                  if (reportTo) qs.set("to", reportTo);
                  return (
                    <a
                      key={rep.key}
                      href={`/api/admin/reports/export?${qs.toString()}`}
                      className="flex items-center justify-between rounded-xl border border-[#E2E5EB] bg-[#F5F6F8] p-4 text-xs font-semibold text-[#111111] hover:border-[#315CF5]"
                    >
                      <span>{rep.label}</span>
                      <Download className="h-4 w-4 text-[#315CF5]" />
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          {/* 9. ADMIN ROLES (SUPER ADMIN ONLY) */}
          {section === "roles" && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#315CF5]" />
                  <h2 className="font-heading text-base font-bold">
                    Assign Admin Control Center Roles (Super Admin Only)
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="email"
                    value={roleTargetEmail}
                    onChange={(e) => setRoleTargetEmail(e.target.value)}
                    placeholder="User email address"
                    className="h-9 flex-1 rounded-lg border border-[#E2E5EB] px-3 text-xs"
                  />
                  <select
                    value={roleSelection}
                    onChange={(e) => setRoleSelection(e.target.value)}
                    className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-3 text-xs"
                  >
                    <option value="super_admin">Super Admin</option>
                    <option value="admin">Admin</option>
                    <option value="moderator">Moderator</option>
                    <option value="finance_admin">Finance Admin</option>
                    <option value="support_admin">Support Admin</option>
                  </select>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() =>
                      openConfirm({
                        title: `Update Admin Role for ${roleTargetEmail}`,
                        description: "Grants or updates Control Center RBAC permissions.",
                        requireReason: true,
                        confirmLabel: "Apply Role Change",
                        onConfirm: async (reason) => {
                          await apiMutate("/api/admin/roles", "PATCH", { email: roleTargetEmail, role: "admin", adminRole: roleSelection, reason }, loadRoles);
                        },
                      })
                    }
                  >
                    Assign Role
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                      <th className="px-4 py-3">Admin Email</th>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Admin Sub-Role</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rolesData.admins.map((a) => (
                      <tr key={a.id} className="border-b border-[#ECEEF2] last:border-none">
                        <td className="px-4 py-3 font-semibold">{a.email}</td>
                        <td className="px-4 py-3">{a.full_name || "—"}</td>
                        <td className="px-4 py-3 uppercase font-medium text-[#315CF5]">{a.admin_role ?? "super_admin"}</td>
                        <td className="px-4 py-3 capitalize">{a.account_status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 10. ADMIN ACTIVITY LOG */}
          {section === "audit" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3 rounded-2xl border border-[#E2E5EB] bg-white p-4">
                <input
                  value={auditFilter}
                  onChange={(e) => {
                    setAuditFilter(e.target.value);
                    setAuditPage(1);
                  }}
                  placeholder="Filter activity by action (e.g. brand., product., refund)..."
                  className="h-9 flex-1 rounded-lg border border-[#E2E5EB] px-3 text-xs"
                />
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3">Administrator</th>
                      <th className="px-4 py-3">Action / Entity</th>
                      <th className="px-4 py-3">State Diff</th>
                      <th className="px-4 py-3">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditData.logs.map((log) => (
                      <tr key={log.id} className="border-b border-[#ECEEF2] last:border-none">
                        <td className="px-4 py-3 font-mono text-[11px] text-[#6B7280]">
                          {new Date(log.created_at).toLocaleString("en-US")}
                        </td>
                        <td className="px-4 py-3">
                          <div>{log.profiles?.email ?? "System"}</div>
                          <div className="text-[10px] uppercase text-[#315CF5]">
                            {log.profiles?.admin_role ?? ""}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono font-semibold text-[#111111]">{log.action}</div>
                          <div className="text-[#6B7280]">{log.entity_type}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[10px] text-[#6B7280]">
                          {log.previous_value ? `${JSON.stringify(log.previous_value)} → ` : ""}
                          {log.new_value ? JSON.stringify(log.new_value) : "—"}
                        </td>
                        <td className="px-4 py-3 text-[#6B7280]">{log.reason ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between text-xs text-[#6B7280]">
                <span>Page {auditData.pagination.page} of {auditData.pagination.totalPages}</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={auditPage <= 1} onClick={() => setAuditPage((p) => p - 1)}>Prev</Button>
                  <Button size="sm" variant="outline" disabled={auditPage >= auditData.pagination.totalPages} onClick={() => setAuditPage((p) => p + 1)}>Next</Button>
                </div>
              </div>
            </div>
          )}

          {/* 11. GROWTH, REFERRALS, PARTNERSHIPS & ANALYTICS */}
          {section === "growth" && (
            <AdminGrowthPanel onNotice={setNotice} />
          )}

          {/* 12. AI INTELLIGENCE CONTROL CENTER */}
          {section === "ai" && (
            <AdminAiControlPanel onNotice={setNotice} />
          )}

          {/* 13. B2B BUSINESS NETWORK MODERATION */}
          {section === "b2b" && (
            <AdminB2bPanel onNotice={setNotice} />
          )}

          {/* 14. PRODUCT INFORMATION MANAGEMENT (PIM) MONITOR */}
          {section === "pim" && (
            <AdminPimPanel onNotice={setNotice} />
          )}

          {/* 15. CUSTOMER LOYALTY & RETENTION CONTROL CENTER */}
          {section === "loyalty" && (
            <AdminLoyaltyPanel onNotice={setNotice} />
          )}

          {/* 16. BRANDORA COMMUNITY MODERATION & CREATOR APPROVALS */}
          {section === "community" && (
            <AdminCommunityPanel onNotice={setNotice} />
          )}

          {/* 17. GLOBAL BRAND INTELLIGENCE & BENCHMARKING */}
          {section === "intelligence" && (
            <AdminIntelligencePanel onNotice={setNotice} />
          )}

          {/* 12. TRUST, LEGAL & SECURITY INFRASTRUCTURE */}
          {section === "security" && (
            <AdminTrustSecurityPanel onNotice={setNotice} />
          )}
        </main>
      </div>

      {/* Sensitive-Action Confirmation Dialog */}
      {confirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <form
            onSubmit={executeConfirm}
            className="w-full max-w-md rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-heading text-lg font-bold text-[#111111]">
              {confirmModal.title}
            </h3>
            <p className="text-xs text-[#6B7280]">{confirmModal.description}</p>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#111111]">
                Reason for Audit Log {confirmModal.requireReason ? "*" : "(Optional)"}
              </label>
              <textarea
                rows={3}
                value={confirmReason}
                onChange={(e) => setConfirmReason(e.target.value)}
                placeholder="Enter clear moderation or administrative reason..."
                className="w-full rounded-lg border border-[#E2E5EB] p-2.5 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={confirmBusy}
                onClick={() => setConfirmModal(null)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" variant="primary" disabled={confirmBusy}>
                {confirmBusy ? "Processing..." : confirmModal.confirmLabel}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
