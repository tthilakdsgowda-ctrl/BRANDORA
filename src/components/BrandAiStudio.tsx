"use client";

import { useState } from "react";
import { Sparkles, CheckCircle2, AlertTriangle, Tags } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface BrandAiStudioProps {
  brandId?: string;
  defaultBrandName?: string;
  defaultCountry?: string;
  defaultCategory?: string;
}

export function BrandAiStudio({
  brandId,
  defaultBrandName = "",
  defaultCountry = "",
  defaultCategory = "Fashion",
}: BrandAiStudioProps) {
  const [brandName, setBrandName] = useState(defaultBrandName);
  const [country, setCountry] = useState(defaultCountry);
  const [category, setCategory] = useState(defaultCategory);
  const [facts, setFacts] = useState("");

  const [copyDraftId, setCopyDraftId] = useState<string | null>(null);
  const [generatedCopy, setGeneratedCopy] = useState<{
    brandDescription: string;
    brandIntro: string;
    brandStory: string;
    seoTitle: string;
    metaDescription: string;
    socialCopy: string;
  } | null>(null);

  const [prodTitle, setProdTitle] = useState("");
  const [prodDesc, setProdDesc] = useState("");
  const [catDraftId, setCatDraftId] = useState<string | null>(null);
  const [catSuggestion, setCatSuggestion] = useState<{
    suggestedCategory: string;
    suggestedSubcategory: string;
    suggestedTags: string[];
    searchKeywords: string[];
    improvedDescription: string;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: "info" | "error"; text: string } | null>(null);

  async function handleGenerateCopy(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/ai/brand-writer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId, brandName, country, category, facts }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: data.error ?? "Failed to draft brand copy." });
        return;
      }
      setCopyDraftId(data.draft?.id ?? null);
      setGeneratedCopy(data.draft?.generated_payload ?? null);
      setNotice({
        type: "info",
        text: "Draft generated and saved as pending_review. Review carefully before approving.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveCopy(applyToBrand: boolean) {
    if (!copyDraftId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/ai/brand-writer", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftId: copyDraftId,
          decision: "approved",
          applyToBrand,
        }),
      });
      if (!res.ok) {
        setNotice({ type: "error", text: "Unable to approve draft." });
        return;
      }
      setNotice({
        type: "info",
        text: applyToBrand
          ? "Copy approved and applied to your brand profile."
          : "Draft marked approved in review history.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleCategorizeProduct(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/ai/categorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: prodTitle, description: prodDesc }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: data.error ?? "Unable to categorize product." });
        return;
      }
      setCatDraftId(data.draft?.id ?? null);
      setCatSuggestion(data.suggestion ?? null);
      setNotice({
        type: "info",
        text: "Categorization & tag suggestions ready for your review.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveCat(decision: "approved" | "rejected") {
    if (!catDraftId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/ai/categorize", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draftId: catDraftId, decision }),
      });
      if (res.ok) {
        setNotice({ type: "info", text: `Categorization suggestion ${decision}.` });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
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

      {/* 1. AI Brand Writing Assistant */}
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#C9A227]" />
          <h2 className="font-heading text-lg font-bold text-[#111111]">
            AI Brand Writing Assistant (Human Review Required)
          </h2>
        </div>
        <p className="mt-1 text-xs text-[#6B7280]">
          Draft descriptions, introductions, brand stories, SEO metadata, and social copy grounded
          strictly in verified facts you enter.
        </p>

        <form onSubmit={handleGenerateCopy} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <input
            type="text"
            required
            value={brandName}
            onChange={(e) => setBrandName(e.target.value)}
            placeholder="Brand Name *"
            className="rounded-lg border border-[#E2E5EB] px-3 py-2"
          />
          <input
            type="text"
            required
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder="Origin Country *"
            className="rounded-lg border border-[#E2E5EB] px-3 py-2"
          />
          <input
            type="text"
            required
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Primary Category *"
            className="rounded-lg border border-[#E2E5EB] px-3 py-2"
          />
          <textarea
            rows={3}
            value={facts}
            onChange={(e) => setFacts(e.target.value)}
            placeholder="Verified brand materials, craftsmanship focus, or product range..."
            className="sm:col-span-3 rounded-lg border border-[#E2E5EB] px-3 py-2"
          />
          <div className="sm:col-span-3">
            <Button type="submit" variant="primary" size="sm" disabled={busy}>
              Generate Reviewable Copy Draft
            </Button>
          </div>
        </form>

        {generatedCopy && (
          <div className="mt-5 space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-4 text-xs">
            <div>
              <span className="font-semibold">SEO Title:</span> {generatedCopy.seoTitle}
            </div>
            <div>
              <span className="font-semibold">Meta Description:</span> {generatedCopy.metaDescription}
            </div>
            <div>
              <span className="font-semibold">Brand Intro:</span> {generatedCopy.brandIntro}
            </div>
            <div>
              <span className="font-semibold">Brand Description:</span> {generatedCopy.brandDescription}
            </div>
            <div>
              <span className="font-semibold">Brand Story:</span> {generatedCopy.brandStory}
            </div>
            <div>
              <span className="font-semibold">Social Post Copy:</span> {generatedCopy.socialCopy}
            </div>
            <div className="flex flex-wrap gap-2 border-t border-[#E5E7EB] pt-3">
              {brandId && (
                <Button size="sm" variant="primary" disabled={busy} onClick={() => void handleApproveCopy(true)}>
                  Approve &amp; Apply to Brand Profile
                </Button>
              )}
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleApproveCopy(false)}>
                Mark Approved Only
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* 2. AI Product Categorization */}
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
        <div className="flex items-center gap-2">
          <Tags className="h-5 w-5 text-[#315CF5]" />
          <h2 className="font-heading text-lg font-bold text-[#111111]">
            AI Product Categorization &amp; Keyword Assistant
          </h2>
        </div>
        <p className="mt-1 text-xs text-[#6B7280]">
          Analyze product details to suggest BRANDORA category taxonomy, tags, search keywords,
          and clean product copy for your approval.
        </p>

        <form onSubmit={handleCategorizeProduct} className="mt-4 space-y-3 text-xs">
          <input
            type="text"
            required
            value={prodTitle}
            onChange={(e) => setProdTitle(e.target.value)}
            placeholder="Product Title *"
            className="w-full rounded-lg border border-[#E2E5EB] px-3 py-2"
          />
          <textarea
            rows={3}
            required
            value={prodDesc}
            onChange={(e) => setProdDesc(e.target.value)}
            placeholder="Product materials, dimensions, features, or specs..."
            className="w-full rounded-lg border border-[#E2E5EB] px-3 py-2"
          />
          <Button type="submit" variant="primary" size="sm" disabled={busy}>
            Suggest Category, Tags &amp; Keywords
          </Button>
        </form>

        {catSuggestion && (
          <div className="mt-5 space-y-2 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-4 text-xs">
            <p>
              <strong>Category:</strong> {catSuggestion.suggestedCategory} →{" "}
              {catSuggestion.suggestedSubcategory}
            </p>
            <p>
              <strong>Tags:</strong> {catSuggestion.suggestedTags.join(", ")}
            </p>
            <p>
              <strong>Search Keywords:</strong> {catSuggestion.searchKeywords.join(", ")}
            </p>
            <p>
              <strong>Improved Description:</strong> {catSuggestion.improvedDescription}
            </p>
            <div className="flex gap-2 pt-2">
              <Button size="sm" variant="primary" disabled={busy} onClick={() => void handleApproveCat("approved")}>
                Approve Suggestion
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleApproveCat("rejected")}>
                Reject
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
