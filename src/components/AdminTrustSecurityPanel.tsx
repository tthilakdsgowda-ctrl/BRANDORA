"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  FileEdit,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { MfaEnrollmentCard } from "@/components/MfaEnrollmentCard";

interface LiveSignal {
  signalType: string;
  severity: string;
  count: number;
  summary: string;
}

interface SecurityIncident {
  id: string;
  title: string;
  category: string;
  severity: string;
  status: string;
  description: string;
  created_at: string;
}

interface FraudAlert {
  id: string;
  signal_type: string;
  severity: string;
  status: string;
  summary: string;
  created_at: string;
}

interface TrustReport {
  id: string;
  target_type: string;
  target_id: string;
  reason: string;
  details: string | null;
  status: string;
  created_at: string;
}

interface IpComplaint {
  id: string;
  complainant_name: string;
  complainant_email: string;
  complaint_type: string;
  affected_url: string;
  ownership_claim: string;
  status: string;
  created_at: string;
}

interface LegalDoc {
  doc_key: string;
  title: string;
  version: string;
  summary: string;
  content: string;
  review_status: string;
  updated_at: string;
}

interface AdminTrustSecurityPanelProps {
  onNotice?: (notice: { type: "info" | "error"; text: string }) => void;
}

export function AdminTrustSecurityPanel({ onNotice }: AdminTrustSecurityPanelProps) {
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [liveSignals, setLiveSignals] = useState<LiveSignal[]>([]);
  const [fraudAlerts, setFraudAlerts] = useState<FraudAlert[]>([]);
  const [incidents, setIncidents] = useState<SecurityIncident[]>([]);
  const [expiringVerifications, setExpiringVerifications] = useState<
    Array<{
      id: string;
      name: string;
      slug: string;
      verification_expires_at: string;
      re_review_required: boolean;
    }>
  >([]);
  const [retentionInfo, setRetentionInfo] = useState<{
    analyticsFingerprintSalt?: string;
    auditLogRetention?: string;
    databaseBackups?: string;
  } | null>(null);

  const [reports, setReports] = useState<TrustReport[]>([]);
  const [complaints, setComplaints] = useState<IpComplaint[]>([]);
  const [legalDocs, setLegalDocs] = useState<LegalDoc[]>([]);

  // New Security Incident Form
  const [incTitle, setIncTitle] = useState("");
  const [incCategory, setIncCategory] = useState("fraud_click");
  const [incSeverity, setIncSeverity] = useState("medium");
  const [incDescription, setIncDescription] = useState("");

  // Legal Editor State
  const [editingDocKey, setEditingDocKey] = useState<string | null>(null);
  const [docTitle, setDocTitle] = useState("");
  const [docVersion, setDocVersion] = useState("");
  const [docSummary, setDocSummary] = useState("");
  const [docContent, setDocContent] = useState("");
  const [docChangeNote, setDocChangeNote] = useState("");
  const [counselReviewed, setCounselReviewed] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [secRes, repRes, compRes, legRes] = await Promise.all([
        fetch("/api/admin/security", { cache: "no-store" }),
        fetch("/api/trust/reports", { cache: "no-store" }),
        fetch("/api/trust/complaints", { cache: "no-store" }),
        fetch("/api/legal", { cache: "no-store" }),
      ]);

      if (secRes.ok) {
        const s = await secRes.json();
        setLiveSignals(s.liveSignals ?? []);
        setFraudAlerts(s.fraudAlerts ?? []);
        setIncidents(s.incidents ?? []);
        setExpiringVerifications(s.expiringVerifications ?? []);
        setRetentionInfo(s.retentionAndBackups ?? null);
      }
      if (repRes.ok) {
        const r = await repRes.json();
        setReports(r.reports ?? []);
      }
      if (compRes.ok) {
        const c = await compRes.json();
        setComplaints(c.complaints ?? []);
      }
      if (legRes.ok) {
        const l = await legRes.json();
        setLegalDocs(l.documents ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function notify(type: "info" | "error", text: string) {
    if (onNotice) onNotice({ type, text });
  }

  async function handleCreateIncident(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("new-incident");
    try {
      const res = await fetch("/api/admin/security", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: incTitle,
          category: incCategory,
          severity: incSeverity,
          description: incDescription,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("error", data.error ?? "Unable to create incident.");
        return;
      }
      setIncTitle("");
      setIncDescription("");
      notify("info", "Security incident logged and recorded in audit log.");
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function updateSecurityItem(
    target: "incident" | "fraud_alert",
    id: string,
    status: string
  ) {
    setBusyId(id);
    try {
      const res = await fetch("/api/admin/security", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target,
          id,
          status,
          note: `Updated via Admin Trust & Security Console (${status})`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("error", data.error ?? "Update failed.");
        return;
      }
      notify("info", `${target.replace("_", " ")} status updated to ${status}.`);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function resolveReport(
    reportId: string,
    status: "resolved" | "dismissed",
    suspendAdCampaign = false
  ) {
    setBusyId(reportId);
    try {
      const res = await fetch("/api/trust/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportId,
          status,
          resolutionNote: suspendAdCampaign
            ? "Ad campaign paused after moderation report review."
            : `Report marked ${status} by administrator.`,
          suspendAdCampaign,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("error", data.error ?? "Failed to update report.");
        return;
      }
      notify("info", suspendAdCampaign ? "Report resolved and campaign paused." : "Report updated.");
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function resolveComplaint(
    complaintId: string,
    status: "under_review" | "action_taken" | "dismissed"
  ) {
    setBusyId(complaintId);
    try {
      const res = await fetch("/api/trust/complaints", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          complaintId,
          status,
          resolutionNote: `IP complaint updated to ${status} by admin review.`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("error", data.error ?? "Failed to update complaint.");
        return;
      }
      notify("info", "IP complaint status updated.");
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  function startEditDoc(doc: LegalDoc) {
    setEditingDocKey(doc.doc_key);
    setDocTitle(doc.title);
    setDocVersion(doc.version);
    setDocSummary(doc.summary);
    setDocContent(doc.content);
    setDocChangeNote("");
    setCounselReviewed(doc.review_status === "counsel_reviewed_approved");
  }

  async function saveLegalDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDocKey) return;
    setBusyId(editingDocKey);
    try {
      const res = await fetch("/api/legal", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          docKey: editingDocKey,
          title: docTitle,
          version: docVersion,
          summary: docSummary,
          content: docContent,
          changeNote: docChangeNote || "Updated in Admin Trust & Security Center",
          reviewStatus: counselReviewed
            ? "counsel_reviewed_approved"
            : "draft_pending_legal_review",
          counselReviewed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("error", data.error ?? "Unable to save legal document.");
        return;
      }
      setEditingDocKey(null);
      notify("info", "Legal document version saved and recorded in version history.");
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8">
      {/* 1. Live Fraud Signals & Security Posture */}
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-bold text-[#111111]">
              Live Fraud Detection &amp; Security Signals
            </h2>
            <p className="text-xs text-[#6B7280]">
              Automated real-time inspection across failed payments, affiliate reversals, duplicate
              listings, unsafe URLs, and unfamiliar logins.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh Signals"}
          </Button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {liveSignals.length === 0 ? (
            <div className="col-span-full flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>No active automated fraud anomalies detected in current records.</span>
            </div>
          ) : (
            liveSignals.map((sig) => (
              <div
                key={sig.signalType}
                className="rounded-xl border border-[#E2E5EB] bg-[#F5F7FA] p-4 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-[#0F172A]">{sig.signalType}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                      sig.severity === "high" || sig.severity === "critical"
                        ? "bg-rose-100 text-rose-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {sig.severity} ({sig.count})
                  </span>
                </div>
                <p className="mt-2 text-[#4B5563]">{sig.summary}</p>
              </div>
            ))
          )}
        </div>

        {retentionInfo && (
          <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#E2E5EB] pt-4 text-xs md:grid-cols-3">
            <div className="rounded-lg bg-[#F5F7FA] p-3">
              <p className="font-semibold text-[#0F172A]">Data Minimization</p>
              <p className="mt-1 text-[#6B7280]">{retentionInfo.analyticsFingerprintSalt}</p>
            </div>
            <div className="rounded-lg bg-[#F5F7FA] p-3">
              <p className="font-semibold text-[#0F172A]">Audit Log Retention</p>
              <p className="mt-1 text-[#6B7280]">{retentionInfo.auditLogRetention}</p>
            </div>
            <div className="rounded-lg bg-[#F5F7FA] p-3">
              <p className="font-semibold text-[#0F172A]">Backups &amp; Recovery</p>
              <p className="mt-1 text-[#6B7280]">{retentionInfo.databaseBackups}</p>
            </div>
          </div>
        )}
      </div>

      {/* 2. Admin MFA & Expiring Brand Verifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <MfaEnrollmentCard />

        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#C9A227]" />
            <h3 className="font-heading text-base font-semibold text-[#0F172A]">
              Brand Verification Expiry &amp; Re-Review Queue
            </h3>
          </div>
          <p className="mt-1 text-xs text-[#6B7280]">
            Verified brands carry a 365-day renewal window before requiring periodic re-review.
          </p>
          <div className="mt-4 space-y-2 text-xs">
            {expiringVerifications.length === 0 ? (
              <p className="rounded-lg border border-[#E5E7EB] bg-[#F5F7FA] px-3 py-4 text-center text-[#6B7280]">
                No expiring brand verifications currently queued.
              </p>
            ) : (
              expiringVerifications.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-lg border border-[#E5E7EB] px-3 py-2"
                >
                  <div>
                    <span className="font-semibold text-[#0F172A]">{b.name}</span>
                    <span className="ml-2 text-[#6B7280]">
                      Expires {String(b.verification_expires_at).slice(0, 10)}
                    </span>
                  </div>
                  <span className="rounded bg-[#F5F7FA] px-2 py-0.5 text-[11px] font-medium">
                    {b.re_review_required ? "Re-review Flagged" : "Active"}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 3. Moderation & Ad Reports + IP Complaints */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
          <h3 className="font-heading text-base font-semibold text-[#0F172A]">
            Ad &amp; Trust Moderation Reports ({reports.length})
          </h3>
          <div className="mt-4 max-h-80 space-y-3 overflow-y-auto text-xs">
            {reports.length === 0 ? (
              <p className="text-[#6B7280]">No moderation reports filed.</p>
            ) : (
              reports.map((rep) => (
                <div key={rep.id} className="rounded-xl border border-[#E5E7EB] p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold uppercase text-[#0F172A]">
                      {rep.target_type} · {rep.target_id.slice(0, 12)}
                    </span>
                    <span className="rounded bg-[#F5F7FA] px-2 py-0.5 font-mono text-[11px]">
                      {rep.status}
                    </span>
                  </div>
                  <p className="mt-1 font-medium text-[#111111]">{rep.reason}</p>
                  {rep.details && <p className="mt-1 text-[#6B7280]">{rep.details}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === rep.id}
                      onClick={() => void resolveReport(rep.id, "resolved", false)}
                    >
                      Mark Resolved
                    </Button>
                    {rep.target_type === "advertisement" && (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={busyId === rep.id}
                        onClick={() => void resolveReport(rep.id, "resolved", true)}
                      >
                        Resolve &amp; Pause Ad
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === rep.id}
                      onClick={() => void resolveReport(rep.id, "dismissed", false)}
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
          <h3 className="font-heading text-base font-semibold text-[#0F172A]">
            Copyright &amp; Trademark Complaints ({complaints.length})
          </h3>
          <div className="mt-4 max-h-80 space-y-3 overflow-y-auto text-xs">
            {complaints.length === 0 ? (
              <p className="text-[#6B7280]">No IP or impersonation complaints logged.</p>
            ) : (
              complaints.map((c) => (
                <div key={c.id} className="rounded-xl border border-[#E5E7EB] p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold uppercase text-[#0F172A]">
                      {c.complaint_type.replace("_", " ")}
                    </span>
                    <span className="rounded bg-[#F5F7FA] px-2 py-0.5 font-mono text-[11px]">
                      {c.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[#111111]">
                    {c.complainant_name} ({c.complainant_email})
                  </p>
                  <p className="mt-0.5 break-all text-[#6B7280]">{c.affected_url}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === c.id}
                      onClick={() => void resolveComplaint(c.id, "under_review")}
                    >
                      Review
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={busyId === c.id}
                      onClick={() => void resolveComplaint(c.id, "action_taken")}
                    >
                      Action Taken
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === c.id}
                      onClick={() => void resolveComplaint(c.id, "dismissed")}
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 4. Security Incidents & Persisted Fraud Alerts */}
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form onSubmit={handleCreateIncident} className="space-y-3 lg:col-span-5">
            <h3 className="flex items-center gap-2 font-heading text-base font-semibold text-[#0F172A]">
              <ShieldAlert className="h-4 w-4 text-[#C9A227]" />
              Log Security Incident
            </h3>
            <input
              type="text"
              required
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              placeholder="Incident headline"
              className="w-full rounded-lg border border-[#E2E5EB] px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={incCategory}
                onChange={(e) => setIncCategory(e.target.value)}
                className="rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 text-xs"
              >
                <option value="fraud_click">Fraud / Click Anomaly</option>
                <option value="auth_anomaly">Authentication Anomaly</option>
                <option value="payment_anomaly">Payment Anomaly</option>
                <option value="malicious_url">Malicious URL</option>
                <option value="unauthorized_access">Unauthorized Access</option>
                <option value="data_protection">Data Protection</option>
                <option value="other">Other</option>
              </select>
              <select
                value={incSeverity}
                onChange={(e) => setIncSeverity(e.target.value)}
                className="rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 text-xs"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <textarea
              required
              rows={3}
              value={incDescription}
              onChange={(e) => setIncDescription(e.target.value)}
              placeholder="Investigation notes and containment steps"
              className="w-full rounded-lg border border-[#E2E5EB] px-3 py-2 text-xs"
            />
            <Button type="submit" size="sm" variant="primary" disabled={busyId === "new-incident"}>
              {busyId === "new-incident" ? "Recording..." : "Record Incident"}
            </Button>
          </form>

          <div className="space-y-3 lg:col-span-7">
            <h3 className="font-heading text-base font-semibold text-[#0F172A]">
              Active Incidents &amp; Alerts ({incidents.length + fraudAlerts.length})
            </h3>
            <div className="max-h-64 space-y-2 overflow-y-auto text-xs">
              {incidents.map((inc) => (
                <div
                  key={inc.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] p-3"
                >
                  <div>
                    <p className="font-semibold text-[#0F172A]">
                      [{inc.severity.toUpperCase()}] {inc.title}
                    </p>
                    <p className="text-[#6B7280]">{inc.description}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === inc.id}
                      onClick={() => void updateSecurityItem("incident", inc.id, "investigating")}
                    >
                      Investigate
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={busyId === inc.id}
                      onClick={() => void updateSecurityItem("incident", inc.id, "resolved")}
                    >
                      Resolve
                    </Button>
                  </div>
                </div>
              ))}
              {fraudAlerts.map((al) => (
                <div
                  key={al.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/40 p-3"
                >
                  <div>
                    <p className="font-semibold text-[#0F172A]">
                      {al.signal_type} ({al.status})
                    </p>
                    <p className="text-[#6B7280]">{al.summary}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === al.id}
                    onClick={() => void updateSecurityItem("fraud_alert", al.id, "resolved")}
                  >
                    Resolve Alert
                  </Button>
                </div>
              ))}
              {incidents.length === 0 && fraudAlerts.length === 0 && (
                <p className="text-[#6B7280]">No persisted security incidents or fraud alerts.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 5. Versioned Legal Document Management */}
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-heading text-lg font-bold text-[#111111]">
              <FileEdit className="h-4 w-4 text-[#C9A227]" />
              Legal Document Versions (Counsel Gate Enforced)
            </h3>
            <p className="text-xs text-[#6B7280]">
              Saving updates creates a versioned snapshot. Documents stay in{" "}
              <code className="font-mono">draft_pending_legal_review</code> unless qualified legal
              counsel sign-off is explicitly confirmed.
            </p>
          </div>
        </div>

        {editingDocKey && (
          <form
            onSubmit={saveLegalDoc}
            className="mt-5 space-y-4 rounded-xl border border-[#0F172A] bg-[#F5F7FA] p-5 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#0F172A]">
                Editing: <code className="font-mono">{editingDocKey}</code>
              </span>
              <button
                type="button"
                onClick={() => setEditingDocKey(null)}
                className="text-[#6B7280] hover:text-[#0F172A]"
              >
                Close Editor
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Document Title"
                className="rounded-lg border border-[#E2E5EB] bg-white px-3 py-2"
              />
              <input
                type="text"
                value={docVersion}
                onChange={(e) => setDocVersion(e.target.value)}
                placeholder="Version (e.g. 1.1)"
                className="rounded-lg border border-[#E2E5EB] bg-white px-3 py-2"
              />
              <input
                type="text"
                value={docChangeNote}
                onChange={(e) => setDocChangeNote(e.target.value)}
                placeholder="Change summary"
                className="rounded-lg border border-[#E2E5EB] bg-white px-3 py-2"
              />
            </div>
            <input
              type="text"
              value={docSummary}
              onChange={(e) => setDocSummary(e.target.value)}
              placeholder="Short summary"
              className="w-full rounded-lg border border-[#E2E5EB] bg-white px-3 py-2"
            />
            <textarea
              rows={6}
              value={docContent}
              onChange={(e) => setDocContent(e.target.value)}
              className="w-full rounded-lg border border-[#E2E5EB] bg-white px-3 py-2 font-mono text-xs"
            />
            <label className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
              <input
                type="checkbox"
                checked={counselReviewed}
                onChange={(e) => setCounselReviewed(e.target.checked)}
              />
              <span>
                Confirm qualified legal counsel has reviewed and approved this exact version for
                publication (<code className="font-mono">counsel_reviewed_approved</code>).
              </span>
            </label>
            <div className="flex gap-2">
              <Button type="submit" size="sm" variant="primary" disabled={busyId === editingDocKey}>
                {busyId === editingDocKey ? "Saving..." : "Save Version"}
              </Button>
            </div>
          </form>
        )}

        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
          {legalDocs.map((doc) => (
            <div
              key={doc.doc_key}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] p-3.5 text-xs"
            >
              <div>
                <p className="font-semibold text-[#0F172A]">
                  {doc.title} <span className="font-normal text-[#6B7280]">v{doc.version}</span>
                </p>
                <p className="mt-0.5 text-[11px] text-[#6B7280]">
                  Status: <code className="font-mono">{doc.review_status}</code>
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => startEditDoc(doc)}>
                Edit Version
              </Button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
