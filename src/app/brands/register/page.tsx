"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Upload } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Button, LinkButton } from "@/components/ui/Button";

interface CategoryOption {
  id: string;
  name: string;
}

export default function BrandRegisterPage() {
  const router = useRouter();
  const { user, configured } = useAuth();

  const [step, setStep] = useState(1);
  const [categories, setCategories] = useState<CategoryOption[]>([]);

  // Step 1
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");

  // Step 2
  const [officialUrl, setOfficialUrl] = useState("");
  const [businessEmail, setBusinessEmail] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [instagram, setInstagram] = useState("");
  const [xUrl, setXUrl] = useState("");
  const [linkedin, setLinkedin] = useState("");

  // Step 3 (files)
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);

  // Step 4 (verification evidence)
  const [regNumber, setRegNumber] = useState("");
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/categories")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { categories?: CategoryOption[] } | null) => {
        if (d?.categories) setCategories(d.categories);
      })
      .catch(() => {});
  }, []);

  const validateStep = (currentStep: number): boolean => {
    setError("");
    if (currentStep === 1) {
      if (name.trim().length < 2) {
        setError("Brand name must be at least 2 characters.");
        return false;
      }
      if (!country.trim()) {
        setError("Country of origin is required.");
        return false;
      }
      if (selectedCategories.length === 0) {
        setError("Please select at least one business category.");
        return false;
      }
    }
    if (currentStep === 2) {
      if (!/^https?:\/\/.+\..+/.test(officialUrl.trim())) {
        setError("Enter a valid official website URL starting with https://");
        return false;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessEmail.trim())) {
        setError("Enter a valid business email address.");
        return false;
      }
      for (const [label, val] of [
        ["Instagram", instagram],
        ["X", xUrl],
        ["LinkedIn", linkedin],
      ]) {
        if (val.trim() && !/^https?:\/\/.+\..+/.test(val.trim())) {
          setError(`${label} URL must start with http:// or https://`);
          return false;
        }
      }
    }
    if (currentStep === 3) {
      if (logoFile && logoFile.size > 2 * 1024 * 1024) {
        setError("Logo must be 2MB or smaller.");
        return false;
      }
      if (bannerFile && bannerFile.size > 5 * 1024 * 1024) {
        setError("Cover banner must be 5MB or smaller.");
        return false;
      }
    }
    return true;
  };

  const handleSubmit = async (submitStatus: "draft" | "submitted") => {
    if (!validateStep(1) || !validateStep(2) || !validateStep(3)) return;
    setSubmitting(true);
    setError("");

    try {
      // 1. Create Brand record
      const socialLinks: Record<string, string> = {};
      if (instagram.trim()) socialLinks.instagram = instagram.trim();
      if (xUrl.trim()) socialLinks.x = xUrl.trim();
      if (linkedin.trim()) socialLinks.linkedin = linkedin.trim();

      const createRes = await fetch("/api/brands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          country: country.trim(),
          categoryIds: selectedCategories,
          tagline: tagline.trim(),
          description: description.trim(),
          officialUrl: officialUrl.trim(),
          businessEmail: businessEmail.trim(),
          contactPerson: contactPerson.trim(),
          contactPhone: contactPhone.trim(),
          socialLinks,
          submitStatus,
        }),
      });
      const createData = await createRes.json();
      if (!createRes.ok || !createData.brand) {
        setError(createData.error ?? "Brand registration failed.");
        setSubmitting(false);
        return;
      }

      const brand = createData.brand as { id: string; slug: string };

      // 2. Upload Logo & Banner if selected
      const uploadFile = async (bucket: string, file: File) => {
        const fd = new FormData();
        fd.append("bucket", bucket);
        fd.append("brandId", brand.id);
        fd.append("file", file);
        const res = await fetch("/api/storage/upload", { method: "POST", body: fd });
        return res.ok ? await res.json() : null;
      };

      const assetPatch: Record<string, string> = {};
      if (logoFile) {
        const up = await uploadFile("brand-logos", logoFile);
        if (up?.publicUrl) assetPatch.logoUrl = up.publicUrl;
      }
      if (bannerFile) {
        const up = await uploadFile("brand-banners", bannerFile);
        if (up?.publicUrl) assetPatch.coverUrl = up.publicUrl;
      }
      if (Object.keys(assetPatch).length > 0) {
        await fetch(`/api/brands/${brand.slug}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(assetPatch),
        });
      }

      // 3. Submit Verification Evidence if provided
      if (regNumber.trim()) {
        let evidencePath: string | null = null;
        if (evidenceFile) {
          const ev = await uploadFile("verification-evidence", evidenceFile);
          if (ev?.storagePath) evidencePath = ev.storagePath;
        }
        await fetch(`/api/brands/${brand.slug}/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            businessRegistrationNumber: regNumber.trim(),
            officialDomain: officialUrl.trim(),
            evidencePath,
          }),
        });
      }

      router.push("/dashboard/brand");
    } catch {
      setError("Network error submitting brand registration.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-5 py-12 sm:px-7">
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-7 sm:p-9 shadow-soft">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#315CF5]">
              Partner Onboarding · Step {step} of 4
            </p>
            <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#111111]">
              Register Your Brand
            </h1>
          </div>
          <LinkButton href="/dashboard/brand" variant="outline" size="sm">
            Back to Dashboard
          </LinkButton>
        </div>

        {!configured && (
          <div className="mb-5 rounded-xl border border-[#C9A45C]/45 bg-[#FAF6EE] px-4 py-3 text-xs text-[#6B532B]">
            Supabase credentials are not configured yet; submission requires an active Brand Owner session.
          </div>
        )}
        {configured && !user && (
          <div className="mb-5 rounded-xl border border-[#315CF5]/30 bg-[#EEF2FF] px-4 py-3 text-xs text-[#111111]">
            Please sign in with a Brand Owner account before registering your brand.{" "}
            <LinkButton href="/auth" variant="primary" size="sm" className="ml-2">
              Sign In
            </LinkButton>
          </div>
        )}

        {/* Stepper Bar */}
        <div className="mb-7 grid grid-cols-4 gap-2">
          {["Identity", "Contact & Links", "Logo & Banner", "Verification"].map(
            (lbl, i) => {
              const s = i + 1;
              return (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setStep(s)}
                  className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    step === s
                      ? "border-[#315CF5] bg-[#EEF2FF] text-[#315CF5]"
                      : step > s
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-[#E2E5EB] bg-[#F5F6F8] text-[#6B7280]"
                  }`}
                >
                  <span className="block text-[10px] uppercase tracking-wider">
                    Step {s}
                  </span>
                  <span className="font-semibold">{lbl}</span>
                </button>
              );
            }
          )}
        </div>

        {/* Step 1: Identity & Categories */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Brand Name *</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Nordic Atelier"
                  className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Country *</label>
                <input
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="e.g. Sweden"
                  className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium">
                Business Categories *
              </label>
              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => {
                  const active = selectedCategories.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        setSelectedCategories((prev) =>
                          prev.includes(cat.id)
                            ? prev.filter((x) => x !== cat.id)
                            : [...prev, cat.id]
                        )
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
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

            <div>
              <label className="mb-1 block text-xs font-medium">Tagline</label>
              <input
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Concise one-line positioning statement"
                className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">
                Brand Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell shoppers about your craftsmanship, heritage, and product ethos."
                className="w-full rounded-[10px] border border-[#E2E5EB] p-3 text-sm"
              />
            </div>
          </div>
        )}

        {/* Step 2: Official Web & Contact */}
        {step === 2 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">
                Official Website *
              </label>
              <input
                type="url"
                value={officialUrl}
                onChange={(e) => setOfficialUrl(e.target.value)}
                placeholder="https://yourbrand.com"
                className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Business Email *
              </label>
              <input
                type="email"
                value={businessEmail}
                onChange={(e) => setBusinessEmail(e.target.value)}
                placeholder="contact@yourbrand.com"
                className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Contact Person
              </label>
              <input
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Full name"
                className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Contact Phone
              </label>
              <input
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+46 8 500 1234"
                className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Instagram URL</label>
              <input
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="https://instagram.com/yourbrand"
                className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">X / Twitter URL</label>
              <input
                value={xUrl}
                onChange={(e) => setXUrl(e.target.value)}
                placeholder="https://x.com/yourbrand"
                className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">LinkedIn URL</label>
              <input
                value={linkedin}
                onChange={(e) => setLinkedin(e.target.value)}
                placeholder="https://linkedin.com/company/yourbrand"
                className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
              />
            </div>
          </div>
        )}

        {/* Step 3: Visual Assets */}
        {step === 3 && (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="rounded-2xl border border-dashed border-[#CBD0D9] bg-[#F5F6F8] p-5">
              <Upload className="mb-2 h-5 w-5 text-[#315CF5]" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#111111]">Brand Logo</p>
              <p className="mb-3 text-xs text-[#6B7280]">
                SVG, PNG, JPEG, or WebP · max 2MB
              </p>
              <input
                type="file"
                accept="image/svg+xml,image/png,image/jpeg,image/webp"
                onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
                className="text-xs"
              />
              {logoFile && (
                <p className="mt-2 text-xs font-medium text-emerald-700">
                  Selected: {logoFile.name}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-dashed border-[#CBD0D9] bg-[#F5F6F8] p-5">
              <Upload className="mb-2 h-5 w-5 text-[#C9A45C]" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#111111]">Cover Banner</p>
              <p className="mb-3 text-xs text-[#6B7280]">
                PNG, JPEG, or WebP · max 5MB
              </p>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setBannerFile(e.target.files?.[0] ?? null)}
                className="text-xs"
              />
              {bannerFile && (
                <p className="mt-2 text-xs font-medium text-emerald-700">
                  Selected: {bannerFile.name}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Step 4: Verification Evidence & Submit */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#C9A45C]/40 bg-[#FAF6EE] p-4 text-xs text-[#6B532B]">
              Submitted brands enter review before appearing publicly. Verified status is granted only after an administrator reviews your registration and supporting evidence.
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Business Registration Number (Optional for Draft)
              </label>
              <input
                value={regNumber}
                onChange={(e) => setRegNumber(e.target.value)}
                placeholder="e.g. SE-559123-4567"
                className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
              />
            </div>
            <div className="rounded-xl border border-dashed border-[#CBD0D9] bg-[#F5F6F8] p-4">
              <label className="mb-1 block text-xs font-semibold text-[#111111]">
                Supporting Verification Document (Private Bucket · PDF/Image, max 10MB)
              </label>
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
                className="text-xs"
              />
            </div>
          </div>
        )}

        {error && (
          <p className="mt-5 rounded-lg bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {error}
          </p>
        )}

        {/* Navigation Footer */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEEF2] pt-5">
          <Button
            variant="outline"
            disabled={step === 1 || submitting}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
          >
            ← Previous
          </Button>
          <div className="flex flex-wrap gap-2.5">
            {step < 4 ? (
              <Button
                variant="primary"
                onClick={() => {
                  if (validateStep(step)) setStep((s) => s + 1);
                }}
              >
                Next Step →
              </Button>
            ) : (
              <>
                <Button
                  variant="secondary"
                  disabled={submitting}
                  onClick={() => handleSubmit("draft")}
                >
                  Save as Draft
                </Button>
                <Button
                  variant="primary"
                  disabled={submitting}
                  onClick={() => handleSubmit("submitted")}
                >
                  {submitting ? "Submitting..." : "Submit for Admin Review"}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
