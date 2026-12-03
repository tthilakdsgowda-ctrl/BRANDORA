"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/Button";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{
    type: "idle" | "error" | "success";
    text: string;
  }>({ type: "idle", text: "" });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus({ type: "idle", text: "" });
    if (password.length < 8) {
      setStatus({
        type: "error",
        text: "New password must be at least 8 characters.",
      });
      return;
    }
    if (password !== confirm) {
      setStatus({ type: "error", text: "Passwords do not match." });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/update-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({
          type: "error",
          text: data.error ?? "Password reset failed. Ensure you used a valid recovery link.",
        });
        return;
      }
      setStatus({
        type: "success",
        text: "Password updated! Redirecting to your dashboard...",
      });
      setTimeout(() => router.push("/dashboard/customer"), 1200);
    } catch {
      setStatus({ type: "error", text: "Network error updating password." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-[480px] px-5 py-14 sm:px-7">
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-8 shadow-soft">
        <h1 className="mb-2 font-heading text-2xl font-bold text-[#111111]">
          Set New Password
        </h1>
        <p className="mb-6 text-sm text-[#6B7280]">
          Enter a strong password (minimum 8 characters) to complete your password reset.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">
              New Password *
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              Confirm Password *
            </label>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter new password"
              className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm"
            />
          </div>

          {status.type !== "idle" && (
            <p
              role="status"
              className={`rounded-lg px-3.5 py-2.5 text-xs ${
                status.type === "error"
                  ? "bg-red-50 text-red-700"
                  : "bg-emerald-50 text-emerald-800"
              }`}
            >
              {status.text}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={loading}
              className="flex-1"
            >
              {loading ? "Updating..." : "Update Password"}
            </Button>
            <LinkButton href="/auth" variant="outline" size="lg">
              Back to Login
            </LinkButton>
          </div>
        </form>
      </div>
    </div>
  );
}
