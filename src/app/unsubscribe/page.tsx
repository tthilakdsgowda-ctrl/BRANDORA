"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, AlertTriangle, MailX } from "lucide-react";

export default function UnsubscribePage() {
  const [token, setToken] = useState("");
  const [status, setStatus] = useState<"idle" | "working" | "done" | "error">("idle");
  const [message, setMessage] = useState<string>("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("token")?.trim() ?? "";
    setToken(t);
  }, []);

  async function handleUnsubscribe(e: React.FormEvent) {
    e.preventDefault();
    setStatus("working");
    try {
      const res = await fetch("/api/growth/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unsubscribe", token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus("error");
        setMessage(data.error ?? "Unable to process unsubscribe request.");
        return;
      }
      setStatus("done");
      setMessage(data.message ?? "You have been unsubscribed from BRANDORA marketing emails.");
    } catch {
      setStatus("error");
      setMessage("Network error updating your subscription preferences.");
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center">
        <MailX className="mx-auto h-10 w-10 text-[#0F172A]" />
        <h1 className="mt-4 font-heading text-2xl font-bold text-[#0F172A]">
          Manage Email &amp; Marketing Consent
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[#6B7280]">
          Confirm below to opt out of BRANDORA newsletters and promotional updates. Essential
          account security and billing notices continue only when required for active accounts.
        </p>

        {status === "done" && (
          <div className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        {status === "error" && (
          <div className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        <form onSubmit={handleUnsubscribe} className="mt-6 space-y-3">
          <input
            type="text"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Unsubscribe token from email footer"
            className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 font-mono text-xs"
            required
          />
          <button
            type="submit"
            disabled={status === "working" || status === "done"}
            className="w-full rounded-xl bg-[#0F172A] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {status === "working" ? "Updating..." : "Confirm Unsubscribe"}
          </button>
        </form>

        <Link
          href="/legal/privacy-policy"
          className="mt-5 inline-block text-xs text-[#6B7280] underline hover:text-[#0F172A]"
        >
          Read BRANDORA Privacy Policy
        </Link>
      </div>
    </div>
  );
}
