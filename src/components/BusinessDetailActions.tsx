"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  AlertTriangle,
  MessageSquare,
  Flag,
  Send,
  Paperclip,
} from "lucide-react";

interface BusinessDetailActionsProps {
  businessId: string;
  businessName: string;
  isSample?: boolean;
}

export function BusinessDetailActions({
  businessId,
  businessName,
  isSample = false,
}: BusinessDetailActionsProps) {
  const [requirements, setRequirements] = useState("");
  const [quantity, setQuantity] = useState("100");
  const [targetPrice, setTargetPrice] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [destinationCountry, setDestinationCountry] = useState("");
  const [deliveryRequirements, setDeliveryRequirements] = useState("");
  const [notes, setNotes] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string | null>(null);

  const [quickMessage, setQuickMessage] = useState("");
  const [reportReason, setReportReason] = useState("");
  const [showReport, setShowReport] = useState(false);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  async function handleFileAttach(file: File | null) {
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/b2b/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({ type: "err", text: data.error ?? "Attachment upload failed." });
        return;
      }
      setAttachmentUrl(data.url);
      setAttachmentName(data.name);
      setStatusMsg({ type: "ok", text: `Attached file: ${data.name}` });
    } finally {
      setBusy(false);
    }
  }

  async function submitEnquiry(e: React.FormEvent) {
    e.preventDefault();
    if (isSample) {
      setStatusMsg({
        type: "err",
        text: "This is an illustrative sample profile. Register or select an approved live business to submit real wholesale enquiries.",
      });
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/b2b/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientBusinessId: businessId,
          productRequirements: requirements,
          requiredQuantity: Number(quantity) || 1,
          targetPriceDollars: targetPrice ? Number(targetPrice) : undefined,
          currency,
          destinationCountry,
          deliveryRequirements,
          additionalNotes: notes,
          attachmentUrls: attachmentUrl ? [{ name: attachmentName, url: attachmentUrl }] : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({ type: "err", text: data.error ?? "Failed to send enquiry." });
        return;
      }
      setStatusMsg({
        type: "ok",
        text: `Wholesale enquiry sent to ${businessName}. Track updates in your Business Console.`,
      });
      setRequirements("");
      setNotes("");
    } finally {
      setBusy(false);
    }
  }

  async function startChat(e: React.FormEvent) {
    e.preventDefault();
    if (isSample) {
      setStatusMsg({
        type: "err",
        text: "Messaging is disabled on illustrative sample profiles.",
      });
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/b2b/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientBusinessId: businessId,
          body: quickMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({ type: "err", text: data.error ?? "Unable to send message." });
        return;
      }
      setQuickMessage("");
      setStatusMsg({
        type: "ok",
        text: "Message delivered securely. Continue the thread inside /dashboard/business.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function submitReport(e: React.FormEvent) {
    e.preventDefault();
    if (isSample) return;
    setBusy(true);
    try {
      const res = await fetch("/api/b2b/messages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "report",
          reportedBusinessId: businessId,
          reason: reportReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({ type: "err", text: data.error ?? "Report failed." });
        return;
      }
      setReportReason("");
      setShowReport(false);
      setStatusMsg({ type: "ok", text: "Business report logged for administrator moderation." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
            statusMsg.type === "err"
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {statusMsg.type === "err" ? (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Wholesale Enquiry Form */}
      <form
        onSubmit={submitEnquiry}
        className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6"
      >
        <h2 className="font-heading text-lg font-bold text-[#0F172A]">
          Send Wholesale Enquiry to {businessName}
        </h2>
        <textarea
          required
          rows={3}
          value={requirements}
          onChange={(e) => setRequirements(e.target.value)}
          placeholder="Specify product requirements, materials, tolerances, or custom branding *"
          className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-xs"
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <input
            type="number"
            min={1}
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="Quantity *"
            className="rounded-lg border border-[#E5E7EB] px-3 py-2"
          />
          <input
            type="number"
            min={0}
            step="0.01"
            value={targetPrice}
            onChange={(e) => setTargetPrice(e.target.value)}
            placeholder="Target Unit Price"
            className="rounded-lg border border-[#E5E7EB] px-3 py-2"
          />
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2"
          >
            <option value="USD">USD</option>
            <option value="INR">INR</option>
            <option value="EUR">EUR</option>
            <option value="GBP">GBP</option>
            <option value="JPY">JPY</option>
          </select>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          <input
            type="text"
            required
            value={destinationCountry}
            onChange={(e) => setDestinationCountry(e.target.value)}
            placeholder="Destination Country *"
            className="rounded-lg border border-[#E5E7EB] px-3 py-2"
          />
          <input
            type="text"
            value={deliveryRequirements}
            onChange={(e) => setDeliveryRequirements(e.target.value)}
            placeholder="Incoterms / Delivery (e.g. FOB, CIF, DDP)"
            className="rounded-lg border border-[#E5E7EB] px-3 py-2"
          />
        </div>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Additional notes or certification specs needed"
          className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-xs"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F5F7FA] px-3 py-2 text-xs font-medium text-[#0F172A]">
            <Paperclip className="h-3.5 w-3.5" />
            <span>{attachmentName || "Attach Spec / RFQ (PDF/Image)"}</span>
            <input
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              onChange={(e) => void handleFileAttach(e.target.files?.[0] ?? null)}
              className="hidden"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            Submit Wholesale Enquiry
          </button>
        </div>
      </form>

      {/* Direct B2B Messaging Box & Report Button */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-heading text-base font-bold text-[#0F172A]">
            <MessageSquare className="h-4 w-4 text-[#315CF5]" />
            Direct B2B Message
          </h3>
          <Link href="/dashboard/business" className="text-xs font-semibold text-[#315CF5] underline">
            Open Messaging Inbox →
          </Link>
        </div>
        <form onSubmit={startChat} className="flex gap-2">
          <input
            type="text"
            required
            value={quickMessage}
            onChange={(e) => setQuickMessage(e.target.value)}
            placeholder={`Start a direct conversation with ${businessName}...`}
            className="flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[#315CF5] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            Send
          </button>
        </form>

        {!isSample && (
          <div className="border-t border-[#E5E7EB] pt-3">
            <button
              type="button"
              onClick={() => setShowReport((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6B7280] hover:text-rose-700"
            >
              <Flag className="h-3.5 w-3.5" />
              Report suspicious or inaccurate business profile
            </button>
            {showReport && (
              <form onSubmit={submitReport} className="mt-2 flex gap-2">
                <input
                  type="text"
                  required
                  minLength={5}
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Describe the issue (impersonation, spam, misleading capability)..."
                  className="flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs"
                />
                <button type="submit" disabled={busy} className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white">
                  Report
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
