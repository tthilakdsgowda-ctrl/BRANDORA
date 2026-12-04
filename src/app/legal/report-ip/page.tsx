"use client";

import { useState } from "react";
import Link from "next/link";
import { ShieldAlert, Flag, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";

type TabMode = "ip" | "abuse";

export default function ReportIpAndAbusePage() {
  const [tab, setTab] = useState<TabMode>("ip");
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // IP / Trademark / Brand Impersonation fields
  const [complainantName, setComplainantName] = useState("");
  const [complainantEmail, setComplainantEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [complaintType, setComplaintType] = useState<
    "copyright" | "trademark" | "brand_impersonation"
  >("trademark");
  const [affectedUrl, setAffectedUrl] = useState("");
  const [affectedEntityType, setAffectedEntityType] = useState<
    "brand" | "product" | "advertisement" | "other"
  >("brand");
  const [ownershipClaim, setOwnershipClaim] = useState("");
  const [evidenceDescription, setEvidenceDescription] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const [contactPhone, setContactPhone] = useState("");

  // Authenticated Abuse / Ad Report fields
  const [targetType, setTargetType] = useState<
    "advertisement" | "brand" | "product" | "impersonation" | "customer"
  >("advertisement");
  const [targetId, setTargetId] = useState("");
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");

  async function handleIpSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/trust/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          complainantName,
          complainantEmail,
          organization: organization || undefined,
          complaintType,
          affectedUrl,
          affectedEntityType,
          ownershipClaim,
          evidenceDescription,
          evidenceUrl: evidenceUrl || undefined,
          contactPhone: contactPhone || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Failed to submit complaint.");
        return;
      }
      setSuccessMsg(
        `Complaint submitted (Reference ID: ${data.complaint?.id ?? "recorded"}). Our trust and legal review team will review your documentation.`
      );
      setAffectedUrl("");
      setOwnershipClaim("");
      setEvidenceDescription("");
      setEvidenceUrl("");
    } catch {
      setErrorMsg("Network error submitting complaint.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAbuseSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/trust/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType,
          targetId,
          reason,
          details: details || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(
          data.error ?? "Authentication may be required to file an abuse report."
        );
        return;
      }
      setSuccessMsg(
        `Report logged (Reference ID: ${data.report?.id ?? "recorded"}). Administrators will review the item.`
      );
      setTargetId("");
      setReason("");
      setDetails("");
    } catch {
      setErrorMsg("Network error submitting report.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-[#FFFFFF]">
      <section className="border-b border-[#E5E7EB] bg-[#F5F7FA]">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 text-xs text-[#6B7280]">
            <Link href="/" className="hover:text-[#0F172A]">Home</Link>
            <span>/</span>
            <Link href="/legal" className="hover:text-[#0F172A]">Legal &amp; Trust</Link>
            <span>/</span>
            <span className="text-[#0F172A]">Report IP or Abuse</span>
          </div>

          <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight text-[#0F172A]">
            Copyright, Trademark &amp; Trust Reporting
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#6B7280]">
            Submit structured intellectual property complaints, brand impersonation notices, or
            suspicious advertisement reports. All submissions create traceable audit records for
            manual review.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setTab("ip");
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                tab === "ip"
                  ? "bg-[#0F172A] text-white"
                  : "border border-[#E5E7EB] bg-white text-[#0F172A]"
              }`}
            >
              <ShieldAlert className="h-4 w-4 text-[#C9A227]" />
              Copyright / Trademark / Impersonation
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("abuse");
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                tab === "abuse"
                  ? "bg-[#0F172A] text-white"
                  : "border border-[#E5E7EB] bg-white text-[#0F172A]"
              }`}
            >
              <Flag className="h-4 w-4 text-[#C9A227]" />
              Report Ad or Platform Abuse (Signed-in Users)
            </button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        {errorMsg && (
          <div className="mb-6 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-6 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {tab === "ip" ? (
          <form
            onSubmit={handleIpSubmit}
            className="space-y-5 rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#0F172A]">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={complainantName}
                  onChange={(e) => setComplainantName(e.target.value)}
                  placeholder="Rights holder or legal representative"
                  className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A]">
                  Business / Legal Email *
                </label>
                <input
                  type="email"
                  required
                  value={complainantEmail}
                  onChange={(e) => setComplainantEmail(e.target.value)}
                  placeholder="legal@brand.example"
                  className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A]">
                  Organization / Rights Holder
                </label>
                <input
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="Company or trademark owner"
                  className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A]">
                  Contact Phone (Optional)
                </label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+1 ..."
                  className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#0F172A]">
                  Complaint Category *
                </label>
                <select
                  value={complaintType}
                  onChange={(e) =>
                    setComplaintType(
                      e.target.value as "copyright" | "trademark" | "brand_impersonation"
                    )
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
                >
                  <option value="trademark">Trademark Infringement</option>
                  <option value="copyright">Copyright / DMCA Notice</option>
                  <option value="brand_impersonation">Brand Impersonation</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A]">
                  Affected Entity Type
                </label>
                <select
                  value={affectedEntityType}
                  onChange={(e) =>
                    setAffectedEntityType(
                      e.target.value as "brand" | "product" | "advertisement" | "other"
                    )
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
                >
                  <option value="brand">Brand Profile</option>
                  <option value="product">Product Listing</option>
                  <option value="advertisement">Sponsored Placement / Ad</option>
                  <option value="other">Other Platform Page</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A]">
                Affected BRANDORA URL *
              </label>
              <input
                type="url"
                required
                value={affectedUrl}
                onChange={(e) => setAffectedUrl(e.target.value)}
                placeholder="https://brandora.example/brands/..."
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A]">
                Ownership / Registration Statement *
              </label>
              <input
                type="text"
                required
                value={ownershipClaim}
                onChange={(e) => setOwnershipClaim(e.target.value)}
                placeholder="Trademark registration number, jurisdiction, or copyright title"
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A]">
                Detailed Evidence Description *
              </label>
              <textarea
                required
                rows={4}
                value={evidenceDescription}
                onChange={(e) => setEvidenceDescription(e.target.value)}
                placeholder="Describe the unauthorized material, official source links, and requested action."
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A]">
                Official Evidence URL (Optional HTTPS link)
              </label>
              <input
                type="url"
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
                placeholder="https://official-registry.example/record"
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E5E7EB] pt-5">
              <p className="text-xs text-[#6B7280]">
                See our <Link href="/legal/copyright-policy" className="underline">Copyright Policy</Link> before submitting.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit IP Complaint
              </button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={handleAbuseSubmit}
            className="space-y-5 rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#0F172A]">
                  Report Target Type *
                </label>
                <select
                  value={targetType}
                  onChange={(e) =>
                    setTargetType(
                      e.target.value as
                        | "advertisement"
                        | "brand"
                        | "product"
                        | "impersonation"
                        | "customer"
                    )
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
                >
                  <option value="advertisement">Sponsored Advertisement</option>
                  <option value="impersonation">Brand Impersonation</option>
                  <option value="brand">Brand Listing</option>
                  <option value="product">Product Listing</option>
                  <option value="customer">Customer Account Abuse</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F172A]">
                  Target ID or Slug *
                </label>
                <input
                  type="text"
                  required
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  placeholder="Campaign UUID, brand slug, or product ID"
                  className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A]">
                Reason Summary *
              </label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Misleading redirect destination, spam listing, unauthorized ad creative"
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A]">
                Additional Details
              </label>
              <textarea
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Share steps or context to assist moderator inspection."
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm focus:border-[#0F172A] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E5E7EB] pt-5">
              <p className="text-xs text-[#6B7280]">
                Signed-in session required (<Link href="/auth" className="underline">Sign in</Link>).
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Moderation Report
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
