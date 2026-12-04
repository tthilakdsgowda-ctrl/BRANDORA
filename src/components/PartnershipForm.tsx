"use client";

import { useState } from "react";
import { CheckCircle2, AlertTriangle, Loader2, Handshake } from "lucide-react";
import { PARTNERSHIP_TYPES } from "@/lib/growth/core";

export function PartnershipForm({ defaultCountry = "" }: { defaultCountry?: string }) {
  const [businessName, setBusinessName] = useState("");
  const [website, setWebsite] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [businessEmail, setBusinessEmail] = useState("");
  const [country, setCountry] = useState(defaultCountry);
  const [partnershipType, setPartnershipType] = useState<string>(PARTNERSHIP_TYPES[0].value);
  const [proposal, setProposal] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setSuccess(null);
    setError(null);

    try {
      const res = await fetch("/api/growth/partnerships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName,
          website,
          contactPerson,
          businessEmail,
          country,
          partnershipType,
          proposal,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to submit partnership application.");
        return;
      }

      setSuccess(
        `Partnership application recorded (Reference: ${data.application?.id ?? "submitted"}). Our Business Development team will review your proposal.`
      );
      setBusinessName("");
      setWebsite("");
      setContactPerson("");
      setBusinessEmail("");
      setCountry(defaultCountry);
      setProposal("");
    } catch {
      setError("Network error submitting application. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8"
    >
      <div className="flex items-center gap-2.5">
        <div className="rounded-lg bg-[#F5F7FA] p-2 text-[#0F172A]">
          <Handshake className="h-5 w-5 text-[#C9A227]" />
        </div>
        <div>
          <h3 className="font-heading text-lg font-bold text-[#0F172A]">
            Partnership Application
          </h3>
          <p className="text-xs text-[#6B7280]">
            International brands, affiliate merchants, and regional media partners.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium text-[#0F172A]">
            Business Name *
          </label>
          <input
            type="text"
            required
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="Registered company or brand name"
            className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#0F172A]">
            Official Website (HTTPS) *
          </label>
          <input
            type="url"
            required
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="https://company.example"
            className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#0F172A]">
            Contact Person *
          </label>
          <input
            type="text"
            required
            value={contactPerson}
            onChange={(e) => setContactPerson(e.target.value)}
            placeholder="Full name and role"
            className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#0F172A]">
            Business Email *
          </label>
          <input
            type="email"
            required
            value={businessEmail}
            onChange={(e) => setBusinessEmail(e.target.value)}
            placeholder="partnerships@company.example"
            className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#0F172A]">
            Country / Primary Market *
          </label>
          <input
            type="text"
            required
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder="e.g., India, United States, Japan, UK, Germany"
            className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#0F172A]">
            Partnership Type *
          </label>
          <select
            value={partnershipType}
            onChange={(e) => setPartnershipType(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
          >
            {PARTNERSHIP_TYPES.map((pt) => (
              <option key={pt.value} value={pt.value}>
                {pt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[#0F172A]">
          Partnership Proposal *
        </label>
        <textarea
          required
          rows={4}
          minLength={20}
          value={proposal}
          onChange={(e) => setProposal(e.target.value)}
          placeholder="Outline your catalog scope, target countries, integration readiness, and expected timeline."
          className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-4">
        <p className="text-[11px] text-[#6B7280]">
          Submissions are reviewed by BRANDORA administrators under strict data privacy rules.
        </p>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1E293B] disabled:opacity-50"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Submit Application
        </button>
      </div>
    </form>
  );
}
