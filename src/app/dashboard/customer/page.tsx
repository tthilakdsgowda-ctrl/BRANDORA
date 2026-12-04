"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check, Download, FolderPlus, Trash2 } from "lucide-react";
import { BRANDS, CATEGORIES, PRODUCTS } from "@/data/catalog";
import type { Brand, Product } from "@/types/brandora";
import { useAuth } from "@/context/AuthContext";
import { useFavorites } from "@/context/FavoritesContext";
import { DashboardShell } from "@/components/DashboardShell";
import { BrandCard } from "@/components/BrandCard";
import { ProductCard } from "@/components/ProductCard";
import { MfaEnrollmentCard } from "@/components/MfaEnrollmentCard";
import { CustomerRewardsPanel } from "@/components/CustomerRewardsPanel";
import { Button, LinkButton } from "@/components/ui/Button";

interface CustomCollection {
  id: string;
  name: string;
  description: string;
  items: { id: string; brandId?: string | null; productId?: string | null }[];
}

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export default function CustomerDashboardPage() {
  const router = useRouter();
  const { user, configured, refreshSession } = useAuth();
  const {
    favouriteBrands,
    savedProducts,
    recentlyViewed,
    recentlyViewedBrands,
    interests,
    hydrated,
    clearViewingHistory,
    setLocalInterests,
  } = useFavorites();

  const [tab, setTab] = useState("overview");

  // Profile fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [country, setCountry] = useState("Global");
  const [currency, setCurrency] = useState("USD");
  const [language, setLanguage] = useState("en");
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [selectedInterests, setSelectedInterests] = useState<string[]>(interests);

  // Privacy & Notification consents
  const [notifPrefs, setNotifPrefs] = useState({
    brand_updates: true,
    new_products: true,
    saved_availability: true,
    price_drops: true,
    mobile_push: true,
    account_security: true,
  });
  const [privacyConsent, setPrivacyConsent] = useState({
    personalization: true,
    recently_viewed: true,
    marketing_emails: false,
  });

  // Collections & Notifications
  const [collections, setCollections] = useState<CustomCollection[]>([]);
  const [newColName, setNewColName] = useState("");
  const [newColDesc, setNewColDesc] = useState("");
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Recommendations
  const [recBrands, setRecBrands] = useState<Brand[]>([]);
  const [recProducts, setRecProducts] = useState<Product[]>([]);

  // Password & Account Deletion
  const [newPassword, setNewPassword] = useState("");
  const [confirmDelete, setConfirmDelete] = useState("");

  // Feedback state
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{
    type: "idle" | "error" | "success";
    text: string;
  }>({ type: "idle", text: "" });

  // Load profile, collections & notifications when authenticated
  const loadAccountData = useCallback(async () => {
    if (!configured || !user) return;

    try {
      const [profRes, colRes, notifRes] = await Promise.all([
        fetch("/api/profile"),
        fetch("/api/customer/collections"),
        fetch("/api/customer/notifications"),
      ]);

      if (profRes.ok) {
        const pData = await profRes.json();
        const p = pData.profile;
        if (p) {
          setName(p.full_name ?? "");
          setEmail(p.email ?? user.email);
          setAvatarUrl(p.avatar_url ?? null);
          setCountry(p.country ?? "Global");
          setCurrency(p.preferred_currency ?? "USD");
          setLanguage(p.preferred_language ?? "en");
          setCreatedAt(p.created_at ?? null);
          if (Array.isArray(p.interests) && p.interests.length > 0) {
            setSelectedInterests(p.interests);
            setLocalInterests(p.interests);
          }
          if (p.notification_preferences) {
            setNotifPrefs((prev) => ({ ...prev, ...p.notification_preferences }));
          }
          if (p.privacy_consent) setPrivacyConsent(p.privacy_consent);
        }
      }

      if (colRes.ok) {
        const cData = await colRes.json();
        setCollections(
          (cData.collections ?? []).map((c: { id: string; name: string; description: string; collection_items?: { id: string; brand_id?: string; product_id?: string }[] }) => ({
            id: c.id,
            name: c.name,
            description: c.description,
            items: (c.collection_items ?? []).map((ci) => ({
              id: ci.id,
              brandId: ci.brand_id,
              productId: ci.product_id,
            })),
          }))
        );
      }

      if (notifRes.ok) {
        const nData = await notifRes.json();
        setNotifications(nData.notifications ?? []);
      }
    } catch {
      // Handled gracefully
    }
  }, [configured, user, setLocalInterests]);

  useEffect(() => {
    loadAccountData();
  }, [loadAccountData]);

  // Load Personalized Recommendations
  useEffect(() => {
    if (!privacyConsent.personalization) {
      setRecBrands([]);
      setRecProducts([]);
      return;
    }
    const qs = selectedInterests.length
      ? `?interests=${encodeURIComponent(selectedInterests.join(","))}`
      : "";
    fetch(`/api/customer/recommendations${qs}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { brands?: Brand[]; products?: Product[] } | null) => {
        if (!data) return;
        setRecBrands(data.brands ?? []);
        setRecProducts(data.products ?? []);
      })
      .catch(() => {});
  }, [selectedInterests, privacyConsent.personalization]);

  const favBrandList = hydrated
    ? BRANDS.filter((b) => favouriteBrands.includes(b.id))
    : [];
  const savedProductList = hydrated
    ? PRODUCTS.filter((p) => savedProducts.includes(p.id))
    : [];
  const recentProductList = hydrated
    ? recentlyViewed
        .map((id) => PRODUCTS.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p))
    : [];
  const recentBrandList = hydrated
    ? recentlyViewedBrands
        .map((id) => BRANDS.find((b) => b.id === id))
        .filter((b): b is Brand => Boolean(b))
    : [];

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice({ type: "idle", text: "" });
    if (!name.trim()) {
      setNotice({ type: "error", text: "Please enter your full name." });
      return;
    }
    setSaving(true);
    setLocalInterests(selectedInterests);

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: name,
          country,
          preferredCurrency: currency,
          preferredLanguage: language,
          interests: selectedInterests,
          notificationPreferences: notifPrefs,
          privacyConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: data.error ?? "Unable to save profile." });
        return;
      }
      setNotice({ type: "success", text: "Profile, interests, and privacy settings saved." });
    } catch {
      setNotice({ type: "error", text: "Network error saving profile." });
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    setNotice({ type: "idle", text: "" });
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/customer/avatar", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Avatar upload failed." });
      return;
    }
    setAvatarUrl(data.avatarUrl);
    setNotice({ type: "success", text: "Profile image updated." });
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice({ type: "idle", text: "" });
    if (newPassword.length < 8) {
      setNotice({ type: "error", text: "Password must be at least 8 characters." });
      return;
    }
    const res = await fetch("/api/auth/update-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: newPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Failed to update password." });
      return;
    }
    setNewPassword("");
    setNotice({ type: "success", text: "Password updated securely." });
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) {
      setNotice({ type: "error", text: "Collection name is required." });
      return;
    }

    if (configured && user) {
      const res = await fetch("/api/customer/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newColName.trim(), description: newColDesc.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: data.error ?? "Could not create collection." });
        return;
      }
      setCollections((prev) => [
        { id: data.collection.id, name: data.collection.name, description: data.collection.description, items: [] },
        ...prev,
      ]);
    } else {
      setCollections((prev) => [
        { id: "local-" + Date.now(), name: newColName.trim(), description: newColDesc.trim(), items: [] },
        ...prev,
      ]);
    }
    setNewColName("");
    setNewColDesc("");
    setNotice({ type: "success", text: "Collection created." });
  };

  const handleDeleteCollection = async (collectionId: string) => {
    if (configured && user && !collectionId.startsWith("local-")) {
      await fetch(`/api/customer/collections?collectionId=${encodeURIComponent(collectionId)}`, {
        method: "DELETE",
      });
    }
    setCollections((prev) => prev.filter((c) => c.id !== collectionId));
  };

  const handleAddProductToCollection = async (collectionId: string, productId: string) => {
    if (!productId) return;
    if (configured && user && !collectionId.startsWith("local-")) {
      const res = await fetch("/api/customer/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collectionId, productId }),
      });
      if (!res.ok) {
        const d = await res.json();
        setNotice({ type: "error", text: d.error ?? "Could not add item." });
        return;
      }
      await loadAccountData();
    } else {
      setCollections((prev) =>
        prev.map((c) =>
          c.id === collectionId && !c.items.some((i) => i.productId === productId)
            ? { ...c, items: [...c.items, { id: "li-" + Date.now(), productId }] }
            : c
        )
      );
    }
    setNotice({ type: "success", text: "Added product to collection." });
  };

  const handleDeleteAccount = async () => {
    if (confirmDelete !== "DELETE") {
      setNotice({ type: "error", text: 'Type "DELETE" exactly to confirm permanent account deletion.' });
      return;
    }
    const res = await fetch("/api/customer/account", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation: confirmDelete }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "error", text: data.error ?? "Account deletion failed." });
      return;
    }
    await refreshSession();
    router.push("/");
  };

  return (
    <DashboardShell
      eyebrow="Customer Account & Personalization"
      title={`Welcome${name || user?.fullName ? `, ${name || user?.fullName}` : ""}`}
      subtitle={
        createdAt
          ? `Member since ${new Date(createdAt).toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
            })} · Manage collections, preferences, notifications & privacy.`
          : "Manage your profile, favourites, custom collections, viewing history, and personalized discovery."
      }
      tabs={[
        { id: "overview", label: "Overview" },
        {
          id: "collection",
          label: "My Collection",
          badge: favBrandList.length + savedProductList.length,
        },
        {
          id: "activity",
          label: "Activity & History",
          badge: recentProductList.length + recentBrandList.length,
        },
        { id: "notifications", label: "Notifications", badge: unreadCount || "" },
        { id: "rewards", label: "Rewards & Price Alerts" },
        { id: "account", label: "Account, Preferences & Privacy" },
      ]}
      activeTab={tab}
      onTabChange={setTab}
    >
      {notice.type !== "idle" && (
        <div
          role="status"
          className={`mb-5 rounded-xl px-4 py-3 text-xs font-medium ${
            notice.type === "error"
              ? "bg-red-50 text-red-700"
              : "bg-emerald-50 text-emerald-800"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* 1. OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Saved Brands</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#111111]">
                {favBrandList.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Saved Products</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#315CF5]">
                {savedProductList.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Custom Collections</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#111111]">
                {collections.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5">
              <p className="text-xs text-[#6B7280]">Selected Interests</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#C9A45C]">
                {selectedInterests.length}
              </p>
            </div>
          </div>

          {/* Personalized Recommendations */}
          <section>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-heading text-xl font-bold text-[#111111]">
                  Personalized Recommendations
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Based on your interests:{" "}
                  {selectedInterests.length
                    ? selectedInterests.join(", ")
                    : "All categories"}
                </p>
              </div>
              <LinkButton href="/onboarding" variant="outline" size="sm">
                Customize Interests
              </LinkButton>
            </div>

            {!privacyConsent.personalization ? (
              <div className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-6 text-sm text-[#6B7280]">
                Personalized recommendations are turned off in your Privacy Settings.
              </div>
            ) : (
              <div className="space-y-6">
                {recBrands.length > 0 && (
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    {recBrands.slice(0, 2).map((b) => (
                      <BrandCard key={b.id} brand={b} />
                    ))}
                  </div>
                )}
                {recProducts.length > 0 && (
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {recProducts.map((p) => (
                      <ProductCard key={p.id} product={p} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Recently Viewed Preview */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-heading text-xl font-bold text-[#111111]">
                Recently Viewed Products
              </h2>
              <Button variant="ghost" size="sm" onClick={() => setTab("activity")}>
                View All Activity →
              </Button>
            </div>
            {recentProductList.length > 0 ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {recentProductList.slice(0, 3).map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E2E5EB] bg-white p-8 text-center text-sm text-[#6B7280]">
                No recently viewed products yet.
              </div>
            )}
          </section>
        </div>
      )}

      {/* 2. MY COLLECTION */}
      {tab === "collection" && (
        <div className="space-y-8">
          <section>
            <h2 className="mb-4 font-heading text-xl font-bold text-[#111111]">
              Favourite Brands ({favBrandList.length})
            </h2>
            {favBrandList.length > 0 ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {favBrandList.map((brand) => (
                  <BrandCard key={brand.id} brand={brand} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E2E5EB] bg-white p-8 text-center">
                <p className="mb-4 text-sm text-[#6B7280]">No favourite brands saved.</p>
                <LinkButton href="/brands" variant="primary" size="sm">
                  Explore Brands
                </LinkButton>
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-4 font-heading text-xl font-bold text-[#111111]">
              Saved Products ({savedProductList.length})
            </h2>
            {savedProductList.length > 0 ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {savedProductList.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E2E5EB] bg-white p-8 text-center">
                <p className="mb-4 text-sm text-[#6B7280]">No saved products yet.</p>
                <LinkButton href="/products" variant="primary" size="sm">
                  Explore Products
                </LinkButton>
              </div>
            )}
          </section>

          {/* Custom Collections */}
          <section className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
            <h2 className="mb-4 flex items-center gap-2 font-heading text-xl font-bold text-[#111111]">
              <FolderPlus className="h-5 w-5 text-[#315CF5]" aria-hidden="true" />
              Custom Collections ({collections.length})
            </h2>
            <form
              onSubmit={handleCreateCollection}
              className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto]"
            >
              <input
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="Collection name (e.g. Winter Studio Setup)"
                className="h-10 rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
              />
              <input
                value={newColDesc}
                onChange={(e) => setNewColDesc(e.target.value)}
                placeholder="Optional description"
                className="h-10 rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
              />
              <Button type="submit" variant="primary">
                Create Collection
              </Button>
            </form>

            {collections.length > 0 ? (
              <div className="space-y-4">
                {collections.map((col) => (
                  <div
                    key={col.id}
                    className="rounded-xl border border-[#E2E5EB] bg-[#F5F6F8] p-4"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-heading text-base font-bold text-[#111111]">
                          {col.name}
                        </h3>
                        {col.description && (
                          <p className="text-xs text-[#6B7280]">{col.description}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteCollection(col.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    </div>

                    <div className="mb-3 flex flex-wrap gap-2">
                      {col.items.length > 0 ? (
                        col.items.map((item) => {
                          const prod = PRODUCTS.find((p) => p.id === item.productId);
                          return (
                            <span
                              key={item.id}
                              className="rounded-full border border-[#E2E5EB] bg-white px-3 py-1 text-xs font-medium text-[#111111]"
                            >
                              {prod?.title ?? item.productId ?? item.brandId}
                            </span>
                          );
                        })
                      ) : (
                        <span className="text-xs text-[#6B7280]">No items added yet.</span>
                      )}
                    </div>

                    {savedProductList.length > 0 && (
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          handleAddProductToCollection(col.id, e.target.value);
                          e.target.value = "";
                        }}
                        aria-label={`Add saved product to ${col.name}`}
                        className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-2.5 text-xs"
                      >
                        <option value="">+ Add saved product to collection...</option>
                        {savedProductList.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#6B7280]">
                Create personal collections to organize saved brands and products.
              </p>
            )}
          </section>
        </div>
      )}

      {/* 3. ACTIVITY */}
      {tab === "activity" && (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-xl font-bold text-[#111111]">
                Viewing History
              </h2>
              <p className="text-xs text-[#6B7280]">
                Deduplicated per item to avoid excessive tracking.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                await clearViewingHistory();
                setNotice({ type: "success", text: "Viewing history cleared." });
              }}
            >
              Clear Viewing History
            </Button>
          </div>

          <section>
            <h3 className="mb-4 font-heading text-lg font-bold text-[#111111]">
              Recently Viewed Products ({recentProductList.length})
            </h3>
            {recentProductList.length > 0 ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {recentProductList.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E2E5EB] bg-white p-8 text-center text-sm text-[#6B7280]">
                Viewing history is empty.
              </div>
            )}
          </section>

          <section>
            <h3 className="mb-4 font-heading text-lg font-bold text-[#111111]">
              Recently Visited Brands ({recentBrandList.length})
            </h3>
            {recentBrandList.length > 0 ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {recentBrandList.map((b) => (
                  <BrandCard key={b.id} brand={b} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E2E5EB] bg-white p-8 text-center text-sm text-[#6B7280]">
                No recently visited brands recorded.
              </div>
            )}
          </section>
        </div>
      )}

      {/* 4. NOTIFICATIONS */}
      {tab === "notifications" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5EB] bg-white p-6">
            <div>
              <h2 className="flex items-center gap-2 font-heading text-xl font-bold text-[#111111]">
                <Bell className="h-5 w-5 text-[#315CF5]" aria-hidden="true" />
                Notification Centre
              </h2>
              <p className="text-xs text-[#6B7280]">
                Brand updates, new products, saved product availability, and account alerts.
              </p>
            </div>
            {notifications.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  await fetch("/api/customer/notifications", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ markAllRead: true }),
                  });
                  setNotifications((prev) =>
                    prev.map((n) => ({ ...n, is_read: true }))
                  );
                }}
              >
                Mark All Read
              </Button>
            )}
          </div>

          {notifications.length > 0 ? (
            <div className="space-y-3">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`flex items-start justify-between gap-4 rounded-2xl border p-4 ${
                    n.is_read
                      ? "border-[#E2E5EB] bg-white"
                      : "border-[#315CF5]/40 bg-[#EEF2FF]/40"
                  }`}
                >
                  <div>
                    <p className="font-heading text-sm font-bold text-[#111111]">
                      {n.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#6B7280]">{n.message}</p>
                  </div>
                  {!n.is_read && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await fetch("/api/customer/notifications", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ id: n.id }),
                        });
                        setNotifications((prev) =>
                          prev.map((x) =>
                            x.id === n.id ? { ...x, is_read: true } : x
                          )
                        );
                      }}
                    >
                      Mark Read
                    </Button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-10 text-center text-sm text-[#6B7280]">
              You’re all caught up — no notifications right now.
            </div>
          )}
        </div>
      )}

      {/* 5. ACCOUNT, PREFERENCES & PRIVACY */}
      {tab === "account" && (
        <div className="space-y-8">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#ECEEF2] pb-5">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-[#E2E5EB] bg-[#F5F6F8] font-heading text-xl font-bold text-[#315CF5]">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt="Profile avatar"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    (name || user?.email || "B").slice(0, 1).toUpperCase()
                  )}
                </div>
                <div>
                  <h2 className="font-heading text-lg font-bold text-[#111111]">
                    Edit Profile &amp; Preferences
                  </h2>
                  <label className="mt-1 inline-block cursor-pointer text-xs font-medium text-[#315CF5] hover:underline">
                    Upload profile image (PNG/JPG/WEBP, max 2MB)
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              {createdAt && (
                <span className="text-xs text-[#6B7280]">
                  Created: {new Date(createdAt).toLocaleDateString("en-US")}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Full Name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Email</label>
                <input
                  value={email || user?.email || ""}
                  readOnly
                  className="h-10 w-full rounded-[10px] border border-[#E2E5EB] bg-[#F5F6F8] px-3 text-sm text-[#6B7280]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Country</label>
                <input
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="h-10 w-full rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="INR">INR (₹)</option>
                    <option value="JPY">JPY (¥)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Language</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="h-10 w-full rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm"
                  >
                    <option value="en">English</option>
                    <option value="fr">Français</option>
                    <option value="de">Deutsch</option>
                    <option value="es">Español</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Interests */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                Discovery Interests
              </p>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((c) => {
                  const active = selectedInterests.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setSelectedInterests((prev) =>
                          prev.includes(c.id)
                            ? prev.filter((x) => x !== c.id)
                            : [...prev, c.id]
                        )
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
                        active
                          ? "border-[#315CF5] bg-[#EEF2FF] text-[#315CF5]"
                          : "border-[#E2E5EB] bg-white text-[#6B7280]"
                      }`}
                    >
                      {active && <Check className="h-3 w-3" aria-hidden="true" />}
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Notification & Privacy Consent */}
            <div className="grid grid-cols-1 gap-4 rounded-xl bg-[#F5F6F8] p-4 sm:grid-cols-2">
              <div className="space-y-2 text-xs">
                <p className="font-semibold text-[#111111]">Notification Preferences</p>
                {(
                  [
                    ["brand_updates", "Brand updates"],
                    ["new_products", "New products"],
                    ["saved_availability", "Saved product availability"],
                    ["price_drops", "Price drops on saved items"],
                    ["mobile_push", "Mobile push alerts"],
                    ["account_security", "Important account alerts"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(notifPrefs[key])}
                      onChange={(e) =>
                        setNotifPrefs((p) => ({ ...p, [key]: e.target.checked }))
                      }
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              <div className="space-y-2 text-xs">
                <p className="font-semibold text-[#111111]">Privacy &amp; Consent</p>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={privacyConsent.personalization}
                    onChange={(e) =>
                      setPrivacyConsent((p) => ({
                        ...p,
                        personalization: e.target.checked,
                      }))
                    }
                  />
                  <span>Enable personalized recommendations</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={privacyConsent.recently_viewed}
                    onChange={(e) =>
                      setPrivacyConsent((p) => ({
                        ...p,
                        recently_viewed: e.target.checked,
                      }))
                    }
                  />
                  <span>Track recently viewed history</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={privacyConsent.marketing_emails}
                    onChange={(e) =>
                      setPrivacyConsent((p) => ({
                        ...p,
                        marketing_emails: e.target.checked,
                      }))
                    }
                  />
                  <span>Optional editorial email dispatches</span>
                </label>
              </div>
            </div>

            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? "Saving..." : "Save Profile & Preferences"}
            </Button>
          </form>

          {/* Change Password */}
          <form
            onSubmit={handleChangePassword}
            className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-4"
          >
            <h2 className="font-heading text-lg font-bold text-[#111111]">
              Change Password
            </h2>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (minimum 8 characters)"
                className="h-10 flex-1 rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
              />
              <Button type="submit" variant="dark">
                Update Password
              </Button>
            </div>
          </form>

          <MfaEnrollmentCard />

          {/* Data Export & Account Deletion */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-3">
              <h2 className="font-heading text-lg font-bold text-[#111111]">
                Export Personal Data
              </h2>
              <p className="text-xs text-[#6B7280]">
                Download a JSON archive of your profile, favourites, collections, viewing history, reviews, and notifications.
              </p>
              <a
                href="/api/customer/export"
                className="inline-flex items-center gap-2 rounded-[10px] border border-[#E2E5EB] bg-[#F5F6F8] px-4 py-2.5 text-xs font-medium text-[#111111] hover:bg-[#ECEEF2]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Export My Data (JSON)
              </a>
            </div>

            <div className="rounded-2xl border border-red-200 bg-red-50/40 p-6 space-y-3">
              <h2 className="font-heading text-lg font-bold text-red-700">
                Delete Account
              </h2>
              <p className="text-xs text-[#6B7280]">
                Permanently deletes your account, profile, favourites, and collections. Type <strong>DELETE</strong> to confirm.
              </p>
              <div className="flex gap-2">
                <input
                  value={confirmDelete}
                  onChange={(e) => setConfirmDelete(e.target.value)}
                  placeholder='Type "DELETE"'
                  className="h-9 flex-1 rounded-lg border border-red-200 bg-white px-3 text-xs"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDeleteAccount}
                  className="border-red-300 text-red-700 hover:bg-red-100"
                >
                  Delete Account
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REWARDS, PRICE ALERTS & COLLECTION SHARING */}
      {tab === "rewards" && (
        <CustomerRewardsPanel />
      )}
    </DashboardShell>
  );
}
