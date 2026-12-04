"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Flag, ShieldCheck, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface AdminB2bBusiness {
  id: string;
  company_name: string;
  country: string;
  category_slug: string;
  approval_status: string;
  verification_status: string;
  listing_tier: string;
  enquiries_count: number;
}

interface AdminB2bPanelProps {
  onNotice?: (notice: { type: "info" | "error"; text: string }) => void;
}

export function AdminB2bPanel({ onNotice }: AdminB2bPanelProps) {
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [businesses, setBusinesses] = useState<AdminB2bBusiness[]>([]);
  const [verifications, setVerifications] = useState<Array<Record<string, unknown>>>([]);
  const [opportunities, setOpportunities] = useState<Array<Record<string, unknown>>>([]);
  const [enquiries, setEnquiries] = useState<Array<Record<string, unknown>>>([]);
  const [reports, setReports] = useState<Array<Record<string, unknown>>>([]);
  const [suspicious, setSuspicious] = useState<
    Array<{ userId: string; enquiriesLast24h: number }>
  >([]);

  function notify(type: "info" | "error", text: string) {
    if (onNotice) onNotice({ type, text });
  }

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/b2b", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setBusinesses(d.businesses ?? []);
        setVerifications(d.verifications ?? []);
        setOpportunities(d.opportunities ?? []);
        setEnquiries(d.enquiries ?? []);
        setReports(d.reports ?? []);
        setSuspicious(d.suspiciousActivity ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function mutateB2b(payload: Record<string, unknown>, msg: string) {
    const id = String(payload.id ?? "busy");
    setBusyId(id);
    try {
      const res = await fetch("/api/admin/b2b", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) {
        notify("error", d.error ?? "B2B admin action failed.");
        return;
      }
      notify("info", msg);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5EB] bg-white p-6">
        <div>
          <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-[#111111]">
            <Building2 className="h-5 w-5 text-[#315CF5]" />
            BRANDORA Business Network Moderation &amp; Governance
          </h2>
          <p className="text-[#6B7280]">
            Businesses: {businesses.length} · Verifications: {verifications.length} · Wholesale Enquiries:{" "}
            {enquiries.length} · Open Reports: {reports.length}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh B2B Queue"}
        </Button>
      </div>

      {suspicious.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4" />
            Suspicious High-Frequency Enquiry Senders (24h)
          </p>
          <ul className="mt-1 space-y-0.5 font-mono text-[11px]">
            {suspicious.map((s) => (
              <li key={s.userId}>User {s.userId}: {s.enquiriesLast24h} wholesale enquiries</li>
            ))}
          </ul>
        </div>
      )}

      {/* Business Profiles & Placement Tiers */}
      <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
        <div className="border-b border-[#E2E5EB] px-4 py-3 font-heading text-sm font-bold">
          Business Profiles &amp; Premium Placements
        </div>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
              <th className="px-4 py-2.5">Company</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Tier</th>
              <th className="px-4 py-2.5">Moderation Actions</th>
            </tr>
          </thead>
          <tbody>
            {businesses.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-[#6B7280]">
                  No registered B2B companies yet.
                </td>
              </tr>
            ) : (
              businesses.map((b) => (
                <tr key={b.id} className="border-b border-[#ECEEF2] last:border-none">
                  <td className="px-4 py-3">
                    <span className="font-semibold text-[#111111]">{b.company_name}</span>
                    <div className="text-[#6B7280]">
                      {b.country} · {b.category_slug} · {b.enquiries_count} enquiries
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono">
                    {b.approval_status} / {b.verification_status}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={b.listing_tier}
                      disabled={busyId === b.id}
                      onChange={(e) =>
                        void mutateB2b(
                          { target: "business", id: b.id, action: "set_tier", listingTier: e.target.value },
                          `Updated tier to ${e.target.value}`
                        )
                      }
                      className="rounded border border-[#E2E5EB] bg-white px-2 py-1"
                    >
                      <option value="free">free</option>
                      <option value="featured">featured</option>
                      <option value="premium_supplier">premium_supplier</option>
                      <option value="sponsored">sponsored</option>
                    </select>
                  </td>
                  <td className="flex flex-wrap gap-1.5 px-4 py-3">
                    <Button size="sm" variant="primary" disabled={busyId === b.id} onClick={() => void mutateB2b({ target: "business", id: b.id, action: "approve" }, "Business approved")}>
                      Approve
                    </Button>
                    <Button size="sm" variant="outline" disabled={busyId === b.id} onClick={() => void mutateB2b({ target: "business", id: b.id, action: "verify" }, "Business verified")}>
                      Verify
                    </Button>
                    <Button size="sm" variant="outline" disabled={busyId === b.id} onClick={() => void mutateB2b({ target: "business", id: b.id, action: "suspend", reason: "Suspended via Admin B2B Console" }, "Business suspended")}>
                      Suspend
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Verifications, Opportunities & Reports */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-3">
          <h3 className="flex items-center gap-2 font-heading text-sm font-bold">
            <ShieldCheck className="h-4 w-4 text-[#C9A227]" />
            Verification Requests ({verifications.length})
          </h3>
          {verifications.length === 0 ? (
            <p className="text-[#6B7280]">No B2B verification requests queued.</p>
          ) : (
            verifications.map((v) => (
              <div key={String(v.id)} className="rounded-xl border border-[#E5E7EB] p-3">
                <p className="font-semibold">Reg #: {String(v.registration_number)} · {String(v.status)}</p>
                <p className="text-[#6B7280]">{String(v.official_domain)}</p>
                <div className="mt-2 flex gap-1.5">
                  <Button size="sm" variant="primary" disabled={busyId === String(v.id)} onClick={() => void mutateB2b({ target: "verification", id: v.id, status: "approved" }, "B2B verification approved")}>
                    Approve
                  </Button>
                  <Button size="sm" variant="outline" disabled={busyId === String(v.id)} onClick={() => void mutateB2b({ target: "verification", id: v.id, status: "rejected", reason: "Insufficient corporate evidence" }, "B2B verification rejected")}>
                    Reject
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-5 space-y-3">
          <h3 className="flex items-center gap-2 font-heading text-sm font-bold">
            <Flag className="h-4 w-4 text-rose-600" />
            Reported Businesses &amp; Opportunities ({reports.length + opportunities.length})
          </h3>
          {reports.map((r) => (
            <div key={String(r.id)} className="rounded-xl border border-rose-200 bg-rose-50/40 p-3">
              <p className="font-semibold text-rose-900">Report: {String(r.reason)} ({String(r.status)})</p>
              <div className="mt-2 flex gap-1.5">
                <Button size="sm" variant="primary" disabled={busyId === String(r.id)} onClick={() => void mutateB2b({ target: "report", id: r.id, status: "resolved", reason: "Moderated by administrator" }, "Report resolved")}>
                  Resolve
                </Button>
                <Button size="sm" variant="outline" disabled={busyId === String(r.id)} onClick={() => void mutateB2b({ target: "report", id: r.id, status: "dismissed" }, "Report dismissed")}>
                  Dismiss
                </Button>
              </div>
            </div>
          ))}
          {opportunities.map((op) => (
            <div key={String(op.id)} className="rounded-xl border border-[#E5E7EB] p-3">
              <p className="font-semibold">{String(op.title)} ({String(op.status)})</p>
              <div className="mt-2 flex gap-1.5">
                <Button size="sm" variant="outline" disabled={busyId === String(op.id)} onClick={() => void mutateB2b({ target: "opportunity", id: op.id, status: "moderated_removed", reason: "Policy violation" }, "Opportunity removed")}>
                  Remove Listing
                </Button>
              </div>
            </div>
          ))}
          {reports.length === 0 && opportunities.length === 0 && (
            <p className="text-[#6B7280]">No reported B2B items or flagged opportunities.</p>
          )}
        </div>
      </div>
    </div>
  );
}
