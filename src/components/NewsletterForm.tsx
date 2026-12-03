"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/Button";

export function NewsletterForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<{
    type: "idle" | "error" | "success";
    message: string;
  }>({ type: "idle", message: "" });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setStatus({
        type: "error",
        message: "Please enter a valid email address.",
      });
      return;
    }
    setStatus({
      type: "success",
      message: `Validated (${trimmed}). Live newsletter storage connects in Phase 4 Supabase integration.`,
    });
    setEmail("");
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
        <Button type="submit" variant="dark" size="md">
          Subscribe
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
