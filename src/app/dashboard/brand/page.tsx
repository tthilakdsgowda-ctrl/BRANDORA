"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Download, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { DashboardShell } from "@/components/DashboardShell";
import { Button, LinkButton } from "@/components/ui/Button";
import { GoldBadge, SampleVerifiedBadge } from "@/components/ui/Badge";
import { BrandAiStudio } from "@/components/BrandAiStudio";
import { BrandPimConsole } from "@/components/BrandPimConsole";
import { BrandIntelligencePanel } from "@/components/BrandIntelligencePanel";
import { formatAdCurrency } from "@/lib/advertising/config";
import type { SubscriptionPlanConfig } from "@/lib/payments/providerRouter";

interface CategoryOption {
  id: string;
  name: string;
}

interface OwnedBrand {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  country: string;
  official_url: string;
  business_email: string;
  contact_person: string;
  contact_phone: string;
  logo_url: string | null;
  cover_url: string | null;
  social_links: Record<string, string>;
  approval_status: string;
  is_verified: boolean;
  brand_categories?: { category_id: string }[];
}

interface OwnedProduct {
  id: string;
  slug: string;
  title: string;
  description: string;
  price_cents: number;
  currency: string;
  category_id: string;
  official_store_url: string;
  availability: string;
  listing_status: string;
  product_images?: { public_url: string }[];
}

interface AuditLogEntry {
  id: string;
  action: string;
  entity_type: string;
  created_at: string;
}

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export default function BrandDashboardPage() {
  const { user, configured } = useAuth();
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(false);

  const [ownedBrand, setOwnedBrand] = useState<OwnedBrand | null>(null);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [products, setProducts] = useState<OwnedProduct[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Analytics (real DB figures)
  const [dateRange, setDateRange] = useState("30d");
  const [analytics, setAnalytics] = useState({
    brandProfileViews: 0,
    productViews: 0,
    officialWebsiteClicks: 0,
    favouriteCount: 0,
    adImpressions: 0,
    adClicks: 0,
  });
  const [dailySeries, setDailySeries] = useState<
    { date: string; views: number; clicks: number }[]
  >([]);

  // Subscription & Transactions (server-validated)
  const [subscription, setSubscription] = useState({
    plan: "free",
    status: "active",
    productLimit: 10,
    isProActive: false,
    billingCycle: "monthly",
    currentPeriodEnd: null as string | null,
    cancelAtPeriodEnd: false,
  });
  const [subBillingCycle, setSubBillingCycle] = useState<"monthly" | "annual">("monthly");
  const [subProvider, setSubProvider] = useState<"stripe" | "razorpay">("stripe");
  const [subPlans, setSubPlans] = useState<SubscriptionPlanConfig[]>([]);
  const [subPayments, setSubPayments] = useState<{
    id: string;
    amount_cents: number;
    currency: string;
    payment_type: string;
    status: string;
    provider?: string;
    invoice_number?: string | null;
    created_at: string;
  }[]>([]);

  // Brand Profile Form State
  const [brandName, setBrandName] = useState("");
  const [country, setCountry] = useState("");
  const [officialUrl, setOfficialUrl] = useState("");
  const [businessEmail, setBusinessEmail] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [instagram, setInstagram] = useState("");
  const [xUrl, setXUrl] = useState("");
  const [linkedin, setLinkedin] = useState("");
  const [selectedCatIds, setSelectedCatIds] = useState<string[]>([]);

  // Product Form State
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [prodTitle, setProdTitle] = useState("");
  const [prodDesc, setProdDesc] = useState("");
  const [prodPrice, setProdPrice] = useState("");
  const [prodCurrency, setProdCurrency] = useState("USD");
  const [prodCategory, setProdCategory] = useState("");
  const [prodUrl, setProdUrl] = useState("");
  const [prodAvailability, setProdAvailability] = useState("in_stock");
  const [prodFile, setProdFile] = useState<File | null>(null);

  // Verification State
  const [regNo, setRegNo] = useState("");
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);

  const [statusMsg, setStatusMsg] = useState<{
    type: "idle" | "error" | "success";
    text: string;
  }>({ type: "idle", text: "" });

  const loadBrandWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const catRes = await fetch("/api/categories");
      if (catRes.ok) {
        const cJson = await catRes.json();
        setCategories(cJson.categories ?? []);
      }

      if (!configured || !user) return;

      const [brandsRes, notifRes] = await Promise.all([
        fetch("/api/brands?mine=true"),
        fetch("/api/customer/notifications"),
      ]);

      if (notifRes.ok) {
        const nJson = await notifRes.json();
        setNotifications(nJson.notifications ?? []);
      }

      if (!brandsRes.ok) return;
      const bJson = (await brandsRes.json()) as { brands?: OwnedBrand[] };
      const first = bJson.brands?.[0] ?? null;
      setOwnedBrand(first);

      if (first) {
        setBrandName(first.name);
        setCountry(first.country);
        setOfficialUrl(first.official_url);
        setBusinessEmail(first.business_email ?? "");
        setContactPerson(first.contact_person ?? "");
        setContactPhone(first.contact_phone ?? "");
        setTagline(first.tagline ?? "");
        setDescription(first.description ?? "");
        setInstagram(first.social_links?.instagram ?? "");
        setXUrl(first.social_links?.x ?? "");
        setLinkedin(first.social_links?.linkedin ?? "");
        setSelectedCatIds(
          (first.brand_categories ?? []).map((bc) => bc.category_id)
        );

        const [prodsRes, subRes, auditRes] = await Promise.all([
          fetch(`/api/products?mine=true&brandId=${encodeURIComponent(first.id)}`),
          fetch(`/api/brand/subscription?brandId=${encodeURIComponent(first.id)}`),
          fetch(`/api/brand/audit-logs?brandId=${encodeURIComponent(first.id)}`),
        ]);

        if (prodsRes.ok) {
          const pJson = await prodsRes.json();
          setProducts(pJson.products ?? []);
        }
        if (subRes.ok) {
          const sJson = await subRes.json();
          if (sJson.subscription) setSubscription(sJson.subscription);
          if (Array.isArray(sJson.plans)) setSubPlans(sJson.plans);
          if (Array.isArray(sJson.payments)) setSubPayments(sJson.payments);
          if (
            typeof sJson.brandCountry === "string" &&
            sJson.brandCountry.toLowerCase() === "india"
          ) {
            setSubProvider("razorpay");
          }
        }
        if (auditRes.ok) {
          const aJson = await auditRes.json();
          setAuditLogs(aJson.auditLogs ?? []);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [configured, user]);

  useEffect(() => {
    loadBrandWorkspace();
  }, [loadBrandWorkspace]);

  useEffect(() => {
    if (!ownedBrand || !configured || !user) return;
    fetch(
      `/api/brand/analytics?brandId=${encodeURIComponent(
        ownedBrand.id
      )}&range=${dateRange}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.metrics) return;
        setAnalytics(data.metrics);
        setDailySeries(data.dailySeries ?? []);
      })
      .catch(() => {});
  }, [ownedBrand, dateRange, configured, user]);

  const handleUpdateBrandProfile = async (submitForReview = false) => {
    if (!ownedBrand) return;
    setStatusMsg({ type: "idle", text: "" });
    const socialLinks: Record<string, string> = {};
    if (instagram.trim()) socialLinks.instagram = instagram.trim();
    if (xUrl.trim()) socialLinks.x = xUrl.trim();
    if (linkedin.trim()) socialLinks.linkedin = linkedin.trim();

    const res = await fetch(`/api/brands/${ownedBrand.slug}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: brandName,
        country,
        officialUrl,
        businessEmail,
        contactPerson,
        contactPhone,
        tagline,
        description,
        socialLinks,
        categoryIds: selectedCatIds,
        submitForReview,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg({ type: "error", text: data.error ?? "Update failed." });
      return;
    }
    setStatusMsg({
      type: "success",
      text: submitForReview
        ? "Brand submitted for administrator review."
        : "Brand profile saved.",
    });
    await loadBrandWorkspace();
  };

  const handleUploadBrandAsset = async (
    bucket: "brand-logos" | "brand-banners",
    file: File | undefined
  ) => {
    if (!file || !ownedBrand) return;
    const fd = new FormData();
    fd.append("bucket", bucket);
    fd.append("brandId", ownedBrand.id);
    fd.append("file", file);
    const res = await fetch("/api/storage/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg({ type: "error", text: data.error ?? "Upload failed." });
      return;
    }
    await fetch(`/api/brands/${ownedBrand.slug}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        bucket === "brand-logos"
          ? { logoUrl: data.publicUrl }
          : { coverUrl: data.publicUrl }
      ),
    });
    setStatusMsg({ type: "success", text: `Updated ${bucket}.` });
    await loadBrandWorkspace();
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownedBrand) return;
    setStatusMsg({ type: "idle", text: "" });

    let uploadedImg: { storagePath: string; publicUrl: string } | null = null;
    if (prodFile) {
      const fd = new FormData();
      fd.append("bucket", "product-images");
      fd.append("brandId", ownedBrand.id);
      fd.append("file", prodFile);
      const upRes = await fetch("/api/storage/upload", { method: "POST", body: fd });
      const upJson = await upRes.json();
      if (!upRes.ok) {
        setStatusMsg({ type: "error", text: upJson.error ?? "Image upload failed." });
        return;
      }
      uploadedImg = {
        storagePath: upJson.storagePath,
        publicUrl: upJson.publicUrl,
      };
    }

    if (editingSlug) {
      const res = await fetch(`/api/products/${editingSlug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: prodTitle,
          description: prodDesc,
          price: Number(prodPrice),
          currency: prodCurrency,
          categoryId: prodCategory,
          officialStoreUrl: prodUrl,
          availability: prodAvailability,
          image: uploadedImg,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({ type: "error", text: data.error ?? "Product update failed." });
        return;
      }
      setStatusMsg({ type: "success", text: "Product updated." });
    } else {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: ownedBrand.id,
          categoryId: prodCategory || categories[0]?.id,
          title: prodTitle,
          description: prodDesc,
          price: Number(prodPrice),
          currency: prodCurrency,
          officialStoreUrl: prodUrl || ownedBrand.official_url,
          availability: prodAvailability,
          images: uploadedImg ? [uploadedImg] : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({ type: "error", text: data.error ?? "Product creation failed." });
        return;
      }
      setStatusMsg({ type: "success", text: `Created product "${data.product.title}".` });
    }

    setEditingSlug(null);
    setProdTitle("");
    setProdDesc("");
    setProdPrice("");
    setProdUrl("");
    setProdFile(null);
    await loadBrandWorkspace();
  };

  const handleTogglePublish = async (p: OwnedProduct) => {
    const nextStatus = p.listing_status === "published" ? "draft" : "published";
    const res = await fetch(`/api/products/${p.slug}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listingStatus: nextStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg({ type: "error", text: data.error ?? "Status change blocked." });
      return;
    }
    setStatusMsg({ type: "success", text: `Product set to ${nextStatus}.` });
    await loadBrandWorkspace();
  };

  const handleDeleteProduct = async (slug: string) => {
    const res = await fetch(`/api/products/${slug}`, { method: "DELETE" });
    if (!res.ok) {
      const d = await res.json();
      setStatusMsg({ type: "error", text: d.error ?? "Delete failed." });
      return;
    }
    setStatusMsg({ type: "success", text: "Product deleted." });
    await loadBrandWorkspace();
  };

  const handleSubscriptionCheckout = async (
    targetPlan: "pro" | "business",
    cycle: "monthly" | "annual"
  ) => {
    if (!ownedBrand) return;
    const res = await fetch("/api/payments/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        purpose: "subscription",
        brandId: ownedBrand.id,
        targetPlan,
        billingCycle: cycle,
        provider: subProvider,
        currency: subProvider === "razorpay" ? "INR" : "USD",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg({
        type: "error",
        text: data.error ?? "Payment gateway initialization failed.",
      });
      return;
    }
    if (data.checkoutUrl) {
      window.location.href = data.checkoutUrl;
      return;
    }
    setStatusMsg({
      type: "success",
      text: `Razorpay order ${data.orderId} created (${data.invoiceNumber}). Complete capture via Razorpay SDK/webhook.`,
    });
    await loadBrandWorkspace();
  };

  const handleSubscriptionAction = async (
    action: "downgrade" | "cancel",
    targetPlan: "free" | "pro" = "free"
  ) => {
    if (!ownedBrand) return;
    const res = await fetch("/api/brand/subscription", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        brandId: ownedBrand.id,
        action,
        targetPlan,
      }),
    });
    const data = await res.json();
    setStatusMsg({
      type: res.ok ? "success" : "error",
      text: data.error ?? (action === "cancel" ? "Subscription cancelled." : `Downgrade to ${targetPlan.toUpperCase()} applied.`),
    });
    await loadBrandWorkspace();
  };

  const handleVerificationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownedBrand) return;
    let evidencePath: string | null = null;
    if (evidenceFile) {
      const fd = new FormData();
      fd.append("bucket", "verification-evidence");
      fd.append("brandId", ownedBrand.id);
      fd.append("file", evidenceFile);
      const up = await fetch("/api/storage/upload", { method: "POST", body: fd });
      const upJson = await up.json();
      if (!up.ok) {
        setStatusMsg({ type: "error", text: upJson.error ?? "Evidence upload failed." });
        return;
      }
      evidencePath = upJson.storagePath;
    }
    const res = await fetch(`/api/brands/${ownedBrand.slug}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessRegistrationNumber: regNo,
        officialDomain: officialUrl || ownedBrand.official_url,
        evidencePath,
      }),
    });
    const data = await res.json();
    setStatusMsg({
      type: res.ok ? "success" : "error",
      text: res.ok
        ? "Verification evidence submitted for admin review."
        : data.error ?? "Verification failed.",
    });
  };

  const unreadNotifs = notifications.filter((n) => !n.is_read).length;

  return (
    <DashboardShell
      eyebrow="Brand Owner Workspace"
      title={ownedBrand ? `${ownedBrand.name} — Dashboard` : "Brand Owner Dashboard"}
      subtitle="Manage your brand registration, public profile, products, real analytics, and subscription."
      statusBadge={
        <div className="flex flex-wrap items-center gap-2">
          {ownedBrand ? (
            <>
              <GoldBadge>Status: {ownedBrand.approval_status.replace("_", " ")}</GoldBadge>
              {ownedBrand.is_verified && <SampleVerifiedBadge label="Verified Brand" />}
            </>
          ) : (
            <LinkButton href="/brands/register" variant="primary" size="sm">
              + Register Your Brand
            </LinkButton>
          )}
        </div>
      }
      tabs={[
        { id: "overview", label: "Overview" },
        { id: "profile", label: "Brand Profile" },
        { id: "products", label: "Product Management", badge: products.length },
        { id: "analytics", label: "Analytics" },
        { id: "intelligence", label: "Intelligence & Competitors" },
        { id: "advertising", label: "Advertising" },
        { id: "subscriptions", label: "Subscriptions" },
        { id: "notifications", label: "Notifications", badge: unreadNotifs || "" },
        { id: "ai", label: "AI Writing & Tags" },
        { id: "pim", label: "PIM Bulk & Sync" },
        { id: "settings", label: "Account Settings" },
      ]}
      activeTab={tab}
      onTabChange={setTab}
    >
      {statusMsg.type !== "idle" && (
        <div
          role="status"
          className={`mb-5 rounded-xl px-4 py-3 text-xs font-medium ${
            statusMsg.type === "error"
              ? "bg-red-50 text-red-700"
              : "bg-emerald-50 text-emerald-800"
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {loading && (
        <div className="mb-5 rounded-xl border border-[#E2E5EB] bg-[#F5F6F8] px-4 py-3 text-xs text-[#6B7280]">
          Loading brand workspace...
        </div>
      )}

      {!ownedBrand && !loading && (
        <div className="mb-6 rounded-2xl border border-[#E2E5EB] bg-white p-8 text-center">
          <h2 className="mb-2 font-heading text-xl font-bold text-[#111111]">
            No Brand Registered Yet
          </h2>
          <p className="mb-5 text-sm text-[#6B7280]">
            Complete our 4-step Brand Registration wizard to create your brand profile, upload visual assets, and submit for approval.
          </p>
          <LinkButton href="/brands/register" variant="primary" size="lg">
            Start Multi-Step Brand Registration →
          </LinkButton>
        </div>
      )}

      {/* 1. OVERVIEW */}
      {tab === "overview" && ownedBrand && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Brand Profile Views</p>
              <p className="mt-1 font-heading text-2xl font-bold">{analytics.brandProfileViews}</p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Official Website Clicks</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#315CF5]">{analytics.officialWebsiteClicks}</p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Products ({subscription.plan.toUpperCase()} quota)</p>
              <p className="mt-1 font-heading text-2xl font-bold">
                {products.length} / {subscription.productLimit}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-heading text-lg font-bold text-[#111111]">
                Approval &amp; Verification Status
              </h2>
              <p className="text-sm text-[#6B7280]">
                Listing Status: <strong className="text-[#111111]">{ownedBrand.approval_status}</strong> · Verification:{" "}
                <strong className="text-[#111111]">{ownedBrand.is_verified ? "Verified" : "Unverified"}</strong>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {["draft", "rejected"].includes(ownedBrand.approval_status) && (
                <Button variant="primary" onClick={() => handleUpdateBrandProfile(true)}>
                  Submit for Admin Review
                </Button>
              )}
              <Button variant="outline" onClick={() => setTab("products")}>
                Manage Products
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 2. BRAND PROFILE */}
      {tab === "profile" && ownedBrand && (
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-5">
          <h2 className="font-heading text-lg font-bold text-[#111111]">
            Brand Profile Management
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Brand Name</label>
              <input value={brandName} onChange={(e) => setBrandName(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Country</label>
              <input value={country} onChange={(e) => setCountry(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Official Website</label>
              <input value={officialUrl} onChange={(e) => setOfficialUrl(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Business Email</label>
              <input value={businessEmail} onChange={(e) => setBusinessEmail(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Contact Person</label>
              <input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Contact Phone</label>
              <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Tagline</label>
              <input value={tagline} onChange={(e) => setTagline(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Description</label>
              <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-[10px] border border-[#E2E5EB] p-3 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Instagram URL</label>
              <input value={instagram} onChange={(e) => setInstagram(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">X / LinkedIn URL</label>
              <input value={xUrl} onChange={(e) => setXUrl(e.target.value)} className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium">Categories</p>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const active = selectedCatIds.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      setSelectedCatIds((prev) =>
                        prev.includes(cat.id)
                          ? prev.filter((x) => x !== cat.id)
                          : [...prev, cat.id]
                      )
                    }
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium ${
                      active
                        ? "border-[#315CF5] bg-[#EEF2FF] text-[#315CF5]"
                        : "border-[#E2E5EB] bg-white text-[#6B7280]"
                    }`}
                  >
                    {active && <Check className="h-3 w-3" aria-hidden="true" />}
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-[#ECEEF2] pt-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Upload Logo (max 2MB)</label>
              <input type="file" accept="image/svg+xml,image/png,image/jpeg,image/webp" onChange={(e) => handleUploadBrandAsset("brand-logos", e.target.files?.[0])} className="text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Upload Banner (max 5MB)</label>
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => handleUploadBrandAsset("brand-banners", e.target.files?.[0])} className="text-xs" />
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button variant="primary" onClick={() => handleUpdateBrandProfile(false)}>
              Save Brand Profile
            </Button>
            {["draft", "rejected"].includes(ownedBrand.approval_status) && (
              <Button variant="dark" onClick={() => handleUpdateBrandProfile(true)}>
                Submit for Review
              </Button>
            )}
          </div>
        </div>
      )}

      {/* 3. PRODUCT MANAGEMENT */}
      {tab === "products" && ownedBrand && (
        <div className="space-y-6">
          <form onSubmit={handleSaveProduct} className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-[#111111]">
                <Plus className="h-4 w-4 text-[#315CF5]" aria-hidden="true" />
                {editingSlug ? "Edit Product" : "Create Product"}
              </h2>
              {editingSlug && (
                <Button size="sm" variant="ghost" onClick={() => setEditingSlug(null)}>
                  Cancel Edit
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input value={prodTitle} onChange={(e) => setProdTitle(e.target.value)} placeholder="Product Title *" className="h-10 rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
              <select value={prodCategory} onChange={(e) => setProdCategory(e.target.value)} className="h-10 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm">
                <option value="">Select Category *</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <div className="flex gap-2">
                <input type="number" step="0.01" value={prodPrice} onChange={(e) => setProdPrice(e.target.value)} placeholder="Price *" className="h-10 flex-1 rounded-[10px] border border-[#E2E5EB] px-3 text-sm" />
                <select value={prodCurrency} onChange={(e) => setProdCurrency(e.target.value)} className="h-10 w-24 rounded-[10px] border border-[#E2E5EB] bg-white px-2 text-sm">
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                </select>
              </div>
              <select value={prodAvailability} onChange={(e) => setProdAvailability(e.target.value)} className="h-10 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm">
                <option value="in_stock">In Stock</option>
                <option value="limited_edition">Limited Edition</option>
                <option value="pre_order">Pre-Order</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
              <input value={prodUrl} onChange={(e) => setProdUrl(e.target.value)} placeholder="Official Product Store URL (https://...) *" className="h-10 rounded-[10px] border border-[#E2E5EB] px-3 text-sm sm:col-span-2" />
              <textarea rows={2} value={prodDesc} onChange={(e) => setProdDesc(e.target.value)} placeholder="Product description" className="rounded-[10px] border border-[#E2E5EB] p-3 text-sm sm:col-span-2" />
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium">Product Image (PNG/JPG/WEBP, max 5MB)</label>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setProdFile(e.target.files?.[0] ?? null)} className="text-xs" />
              </div>
            </div>
            <Button type="submit" variant="primary">
              {editingSlug ? "Save Product Changes" : "Create Product"}
            </Button>
          </form>

          <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.length > 0 ? (
                  products.map((p) => (
                    <tr key={p.id} className="border-b border-[#ECEEF2] last:border-none">
                      <td className="px-4 py-3 font-semibold text-[#111111]">{p.title}</td>
                      <td className="px-4 py-3">{(p.price_cents / 100).toFixed(2)} {p.currency}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-[#F5F6F8] px-2.5 py-0.5 text-xs font-medium">
                          {p.listing_status}
                        </span>
                      </td>
                      <td className="flex justify-end gap-2 px-4 py-3">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingSlug(p.slug);
                            setProdTitle(p.title);
                            setProdDesc(p.description);
                            setProdPrice(String(p.price_cents / 100));
                            setProdCurrency(p.currency);
                            setProdCategory(p.category_id);
                            setProdUrl(p.official_store_url);
                            setProdAvailability(p.availability);
                          }}
                        >
                          Edit
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => handleTogglePublish(p)}>
                          {p.listing_status === "published" ? "Unpublish" : "Publish"}
                        </Button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p.slug)}
                          aria-label={`Delete ${p.title}`}
                          className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[#6B7280]">
                      No products uploaded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. ANALYTICS (Strictly real DB events) */}
      {tab === "analytics" && ownedBrand && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              {(["7d", "30d", "90d", "all"] as const).map((r) => (
                <Button
                  key={r}
                  size="sm"
                  variant={dateRange === r ? "dark" : "outline"}
                  onClick={() => setDateRange(r)}
                >
                  {r === "all" ? "All Time" : `Last ${r}`}
                </Button>
              ))}
            </div>
            {subscription.isProActive ? (
              <a
                href={`/api/brand/analytics?brandId=${encodeURIComponent(
                  ownedBrand.id
                )}&range=${dateRange}&format=csv`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 text-xs font-medium text-[#111111] hover:bg-[#F5F6F8]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export CSV Report
              </a>
            ) : (
              <span className="text-xs text-[#6B7280]">
                CSV export &amp; daily time-series require Pro plan.
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {[
              ["Brand Profile Views", analytics.brandProfileViews],
              ["Product Views", analytics.productViews],
              ["Official Website Clicks", analytics.officialWebsiteClicks],
              ["Favourite Counts", analytics.favouriteCount],
              ["Ad Impressions", analytics.adImpressions],
              ["Ad Clicks", analytics.adClicks],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
                <p className="text-xs text-[#6B7280]">{label}</p>
                <p className="mt-1 font-heading text-2xl font-bold text-[#111111]">{val}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
            <h2 className="mb-3 font-heading text-base font-bold text-[#111111]">
              Daily Performance Breakdown
            </h2>
            {dailySeries.length > 0 ? (
              <div className="space-y-2">
                {dailySeries.map((row) => (
                  <div key={row.date} className="flex items-center gap-3 text-xs">
                    <span className="w-24 font-mono text-[#6B7280]">{row.date}</span>
                    <div className="h-2.5 flex-1 rounded-full bg-[#F5F6F8]">
                      <div
                        className="h-2.5 rounded-full bg-[#315CF5]"
                        style={{ width: `${Math.min(100, row.views * 10)}%` }}
                      />
                    </div>
                    <span className="w-28 text-right font-medium">
                      {row.views} views · {row.clicks} clicks
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#6B7280]">
                No recorded events in this date window yet (Pro daily breakdown populates as real views and clicks are logged).
              </p>
            )}
          </div>
        </div>
      )}

      {/* 4B. BRAND INTELLIGENCE & COMPETITOR BENCHMARKING */}
      {tab === "intelligence" && ownedBrand && (
        <BrandIntelligencePanel brandId={ownedBrand.id} brandName={ownedBrand.name} />
      )}

      {/* 5. ADVERTISING */}
      {tab === "advertising" && (
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-4">
          <h2 className="font-heading text-lg font-bold text-[#111111]">
            Promotional Placements &amp; Advertising
          </h2>
          <p className="text-sm text-[#6B7280]">
            Current Plan: <strong>{subscription.plan.toUpperCase()}</strong>. Paid promotional placements display a visible SPONSORED label and require confirmed active subscription/campaign billing.
          </p>
          <LinkButton href="/dashboard/advertising" variant="primary">
            Open Advertising Console →
          </LinkButton>
        </div>
      )}

      {/* 6. SUBSCRIPTIONS & TRANSACTIONS */}
      {tab === "subscriptions" && ownedBrand && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E5EB] bg-white p-5">
            <div>
              <p className="text-xs font-medium text-[#6B7280]">Current Subscription</p>
              <p className="font-heading text-lg font-bold text-[#111111]">
                {subscription.plan.toUpperCase()} ·{" "}
                <span className="capitalize text-[#315CF5]">{subscription.status.replace("_", " ")}</span>
              </p>
              {subscription.currentPeriodEnd && (
                <p className="text-xs text-[#6B7280]">
                  Period ends: {subscription.currentPeriodEnd.slice(0, 10)}
                  {subscription.cancelAtPeriodEnd ? " (Cancels at period end)" : ""}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-full border border-[#E2E5EB] bg-[#F5F6F8] p-1">
                <button
                  type="button"
                  onClick={() => setSubBillingCycle("monthly")}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    subBillingCycle === "monthly" ? "bg-[#111111] text-white" : "text-[#6B7280]"
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setSubBillingCycle("annual")}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    subBillingCycle === "annual" ? "bg-[#111111] text-white" : "text-[#6B7280]"
                  }`}
                >
                  Annual (Save 20%)
                </button>
              </div>
              <select
                value={subProvider}
                onChange={(e) => setSubProvider(e.target.value as "stripe" | "razorpay")}
                aria-label="Payment gateway"
                className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-3 text-xs font-medium"
              >
                <option value="stripe">Stripe (International)</option>
                <option value="razorpay">Razorpay (India)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {(subPlans.length > 0
              ? subPlans
              : [
                  {
                    plan_key: "free",
                    name: "Free",
                    description: "Essential presence",
                    monthly_price_cents: 0,
                    annual_price_cents: 0,
                    currency: "USD",
                    product_limit: 10,
                    features: ["Public brand profile", "Up to 10 products", "Basic analytics"],
                  },
                  {
                    plan_key: "pro",
                    name: "Pro",
                    description: "Analytics & scale",
                    monthly_price_cents: 5000,
                    annual_price_cents: 48000,
                    currency: "USD",
                    product_limit: 250,
                    features: ["Up to 250 products", "Daily analytics & CSV", "Ad eligibility"],
                  },
                  {
                    plan_key: "business",
                    name: "Business",
                    description: "Global enterprise scale",
                    monthly_price_cents: 10000,
                    annual_price_cents: 96000,
                    currency: "USD",
                    product_limit: 1000,
                    features: ["Up to 1,000 products", "Priority moderation", "Tax-compliant invoices"],
                  },
                ]
            ).map((planItem) => {
              const isCurrent =
                subscription.plan === planItem.plan_key &&
                subscription.status === "active";
              const priceCents =
                subBillingCycle === "annual"
                  ? planItem.annual_price_cents
                  : planItem.monthly_price_cents;
              return (
                <div
                  key={planItem.plan_key}
                  className={`flex flex-col rounded-2xl border bg-white p-6 ${
                    isCurrent
                      ? "border-2 border-[#315CF5]"
                      : planItem.plan_key === "business"
                      ? "border-[#C9A45C]/60"
                      : "border-[#E2E5EB]"
                  }`}
                >
                  <h2 className="font-heading text-xl font-bold text-[#111111]">
                    {planItem.name}
                  </h2>
                  <p className="mt-1 font-heading text-3xl font-bold text-[#111111]">
                    {formatAdCurrency(priceCents, planItem.currency)}{" "}
                    <span className="text-xs font-normal text-[#6B7280]">
                      / {subBillingCycle === "annual" ? "yr" : "mo"}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-[#6B7280]">{planItem.description}</p>
                  <ul className="my-5 space-y-2 text-xs text-[#6B7280]">
                    {(planItem.features ?? []).map((f) => (
                      <li key={f}>✓ {f}</li>
                    ))}
                  </ul>
                  <div className="mt-auto space-y-2">
                    {isCurrent ? (
                      <>
                        <span className="inline-block rounded-full bg-[#EEF2FF] px-3 py-1 text-xs font-semibold text-[#315CF5]">
                          Active Plan
                        </span>
                        {planItem.plan_key !== "free" && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="w-full"
                            onClick={() => handleSubscriptionAction("cancel")}
                          >
                            Cancel Subscription
                          </Button>
                        )}
                      </>
                    ) : planItem.plan_key === "free" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        onClick={() => handleSubscriptionAction("downgrade", "free")}
                      >
                        Downgrade to Free
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        className="w-full"
                        onClick={() =>
                          handleSubscriptionCheckout(
                            planItem.plan_key as "pro" | "business",
                            subBillingCycle
                          )
                        }
                      >
                        Upgrade to {planItem.name} ({subProvider === "razorpay" ? "Razorpay" : "Stripe"})
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
            <div className="border-b border-[#E2E5EB] px-5 py-3.5">
              <h3 className="font-heading text-base font-bold text-[#111111]">
                Billing Transactions &amp; Tax Invoices
              </h3>
            </div>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Purpose</th>
                  <th className="px-4 py-3">Provider</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Receipt</th>
                </tr>
              </thead>
              <tbody>
                {subPayments.length > 0 ? (
                  subPayments.map((tx) => (
                    <tr key={tx.id} className="border-b border-[#ECEEF2] last:border-none">
                      <td className="px-4 py-3 font-mono font-semibold">
                        {tx.invoice_number ?? tx.id.slice(0, 8)}
                      </td>
                      <td className="px-4 py-3 capitalize">{tx.payment_type}</td>
                      <td className="px-4 py-3 uppercase">{tx.provider ?? "stripe"}</td>
                      <td className="px-4 py-3 font-semibold">
                        {formatAdCurrency(tx.amount_cents, tx.currency)}
                      </td>
                      <td className="px-4 py-3 capitalize">{tx.status}</td>
                      <td className="px-4 py-3">
                        <LinkButton href={`/api/payments/invoices/${tx.id}`} variant="outline" size="sm">
                          Invoice
                        </LinkButton>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-[#6B7280]">
                      No billing transactions yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 7. NOTIFICATIONS */}
      {tab === "notifications" && (
        <div className="space-y-3">
          {notifications.length > 0 ? (
            notifications.map((n) => (
              <div key={n.id} className="flex items-start justify-between gap-4 rounded-2xl border border-[#E2E5EB] bg-white p-4">
                <div>
                  <p className="font-heading text-sm font-bold text-[#111111]">{n.title}</p>
                  <p className="mt-0.5 text-xs text-[#6B7280]">{n.message}</p>
                </div>
                <span className="text-[11px] text-[#6B7280]">
                  {new Date(n.created_at).toLocaleDateString("en-US")}
                </span>
              </div>
            ))
          ) : (
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-10 text-center text-sm text-[#6B7280]">
              No brand notifications yet.
            </div>
          )}
        </div>
      )}

      {/* 8. ACCOUNT SETTINGS & VERIFICATION / AUDIT LOGS */}
      {tab === "settings" && ownedBrand && (
        <div className="space-y-6">
          <form onSubmit={handleVerificationSubmit} className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-4">
            <h2 className="font-heading text-lg font-bold text-[#111111]">
              Submit Verification Evidence
            </h2>
            <input
              value={regNo}
              onChange={(e) => setRegNo(e.target.value)}
              placeholder="Business Registration / Tax ID *"
              className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
            />
            <input
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
              className="text-xs"
            />
            <Button type="submit" variant="primary">
              Submit Verification Request
            </Button>
          </form>

          <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
            <h2 className="mb-3 font-heading text-lg font-bold text-[#111111]">
              Security Audit Trail
            </h2>
            {auditLogs.length > 0 ? (
              <ul className="space-y-2 text-xs">
                {auditLogs.map((log) => (
                  <li key={log.id} className="flex justify-between border-b border-[#ECEEF2] pb-2">
                    <span className="font-mono font-medium text-[#111111]">{log.action}</span>
                    <span className="text-[#6B7280]">
                      {new Date(log.created_at).toLocaleString("en-US")}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#6B7280]">No audit log entries yet.</p>
            )}
          </div>
        </div>
      )}

      {/* AI BRAND WRITING & CATEGORIZATION */}
      {tab === "ai" && (
        <BrandAiStudio
          brandId={ownedBrand?.id}
          defaultBrandName={ownedBrand?.name ?? ""}
          defaultCountry={ownedBrand?.country ?? ""}
        />
      )}

      {/* PRODUCT INFORMATION MANAGEMENT (PIM) */}
      {tab === "pim" && ownedBrand && (
        <BrandPimConsole brandId={ownedBrand.id} />
      )}
    </DashboardShell>
  );
}
