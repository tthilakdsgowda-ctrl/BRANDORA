"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/Button";

export function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{
    type: "idle" | "error" | "success";
    message: string;
  }>({ type: "idle", message: "" });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setStatus({
        type: "error",
        message: "Please enter a valid email address.",
      });
      return;
    }

    setSubmitting(true);
    setStatus({ type: "idle", message: "" });
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmed,
          source: "homepage",
          consentGranted: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus({
          type: "error",
          message:
            data.error ?? "Unable to subscribe right now. Please try again later.",
        });
        return;
      }
      setStatus({
        type: "success",
        message:
          data.message ??
          "Subscribed to BRANDORA weekly curated brand dispatches.",
      });
      setEmail("");
    } catch {
      setStatus({
        type: "error",
        message: "Network error while saving subscription.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-2.5">
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          aria-label="Email address for BRANDORA dispatch"
          className="h-11 flex-1 rounded-[10px] border border-[#E2E5EB] bg-white px-3.5 text-sm text-[#111111] focus:border-[#315CF5] focus:outline-none focus:ring-2 focus:ring-[#315CF5]/20"
        />
        <Button type="submit" variant="dark" size="md" disabled={submitting}>
          {submitting ? "Subscribing..." : "Subscribe"}
        </Button>
      </div>
      {status.type !== "idle" && (
        <p
          role="status"
          className={`text-xs ${
            status.type === "error" ? "text-red-600" : "text-emerald-700"
          }`}
        >
          {status.message}
        </p>
      )}
    </form>
  );
}
