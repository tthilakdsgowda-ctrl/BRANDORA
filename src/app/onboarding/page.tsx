"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { CATEGORIES } from "@/data/catalog";
import { useAuth } from "@/context/AuthContext";
import { useFavorites } from "@/context/FavoritesContext";
import { Button } from "@/components/ui/Button";

export default function OnboardingPage() {
  const router = useRouter();
  const { user, configured } = useAuth();
  const { interests, setLocalInterests } = useFavorites();

  const [selected, setSelected] = useState<string[]>(interests);
  const [country, setCountry] = useState("United States");
  const [currency, setCurrency] = useState("USD");
  const [personalizationConsent, setPersonalizationConsent] = useState(true);
  const [historyConsent, setHistoryConsent] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const toggleInterest = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (selected.length === 0) {
      setError("Select at least one category interest to personalize discovery.");
      return;
    }
    setSaving(true);
    setLocalInterests(selected);

    try {
      if (configured && user) {
        const res = await fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            interests: selected,
            country,
            preferredCurrency: currency,
            onboardingCompleted: true,
            privacyConsent: {
              personalization: personalizationConsent,
              recently_viewed: historyConsent,
              marketing_emails: false,
            },
          }),
        });
        if (!res.ok) {
          const data = await res.json();
          setError(data.error ?? "Failed to save onboarding preferences.");
          setSaving(false);
          return;
        }
      }
      router.push("/dashboard/customer");
    } catch {
      setError("Network error saving preferences.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-5 py-12 sm:px-7">
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-7 sm:p-9 shadow-soft">
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#315CF5]">
          Personalize BRANDORA
        </p>
        <h1 className="mb-2 font-heading text-3xl font-bold text-[#111111]">
          What would you like to discover?
        </h1>
        <p className="mb-7 text-sm text-[#6B7280]">
          Select your preferred categories so we can tailor brand and product recommendations. You can update these anytime in your dashboard.
        </p>

        <form onSubmit={handleFinish} className="space-y-7">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {CATEGORIES.map((cat) => {
              const active = selected.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleInterest(cat.id)}
                  aria-pressed={active}
                  className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all focus-ring ${
                    active
                      ? "border-2 border-[#315CF5] bg-[#EEF2FF]"
                      : "border-[#E2E5EB] bg-white hover:border-[#CBD0D9]"
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-heading text-sm font-bold text-[#111111]">
                      {cat.name}
                    </span>
                    {active && (
                      <Check
                        className="h-4 w-4 text-[#315CF5]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <span className="text-[11px] text-[#6B7280]">
                    {cat.sampleCount} items
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-[#ECEEF2] pt-6 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#111111]">
                Country / Market
              </label>
              <input
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#111111]">
                Preferred Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-sm"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl bg-[#F5F6F8] p-4 text-xs text-[#111111]">
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={personalizationConsent}
                onChange={(e) => setPersonalizationConsent(e.target.checked)}
                className="h-4 w-4 rounded border-[#CBD0D9] text-[#315CF5]"
              />
              <span>
                Allow personalized brand &amp; product recommendations based on my selected interests
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={historyConsent}
                onChange={(e) => setHistoryConsent(e.target.checked)}
                className="h-4 w-4 rounded border-[#CBD0D9] text-[#315CF5]"
              />
              <span>
                Save recently viewed brands and products to my Activity history (clearable anytime)
              </span>
            </label>
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-3">
            <Button type="submit" variant="primary" size="lg" disabled={saving}>
              {saving ? "Saving Preferences..." : "Save & Open My Dashboard →"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
