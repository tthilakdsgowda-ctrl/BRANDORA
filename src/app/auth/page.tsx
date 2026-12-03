"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/context/AuthContext";

type AuthMode = "login" | "customer" | "brand" | "recovery";

export default function AuthPage() {
  const router = useRouter();
  const { refreshSession, configured } = useAuth();

  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showResend, setShowResend] = useState(false);
  const [status, setStatus] = useState<{
    type: "idle" | "error" | "success";
    text: string;
  }>({ type: "idle", text: "" });

  const handleGoogleLogin = async () => {
    setStatus({ type: "idle", text: "" });
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/oauth/google", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setStatus({
          type: "error",
          text: data.error ?? "Google OAuth is unavailable until Supabase is configured.",
        });
        return;
      }
      window.location.href = data.url;
    } catch {
      setStatus({ type: "error", text: "Failed to initiate Google login." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      setStatus({
        type: res.ok ? "success" : "error",
        text: data.message ?? data.error ?? "Unable to resend verification.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus({ type: "idle", text: "" });
    setShowResend(false);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setStatus({ type: "error", text: "Please enter a valid email address." });
      return;
    }
    if (mode !== "recovery" && password.length < 8) {
      setStatus({
        type: "error",
        text: "Password must be at least 8 characters.",
      });
      return;
    }
    if ((mode === "customer" || mode === "brand") && !fullName.trim()) {
      setStatus({ type: "error", text: "Please enter your full name." });
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          setStatus({ type: "error", text: data.error ?? "Login failed." });
          return;
        }
        await refreshSession();
        const role = data.user?.role;
        router.push(
          role === "admin"
            ? "/dashboard/admin"
            : role === "brand_owner"
            ? "/dashboard/brand"
            : "/dashboard/customer"
        );
        return;
      }

      if (mode === "customer" || mode === "brand") {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            password,
            fullName,
            accountType: mode === "brand" ? "brand_owner" : "customer",
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setStatus({ type: "error", text: data.error ?? "Registration failed." });
          return;
        }
        await refreshSession();
        setStatus({
          type: "success",
          text: data.message ?? "Registration complete.",
        });
        if (data.requiresEmailConfirmation) {
          setShowResend(true);
        } else {
          router.push(
            mode === "brand" ? "/dashboard/brand" : "/onboarding"
          );
        }
        return;
      }

      if (mode === "recovery") {
        const res = await fetch("/api/auth/recover", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) {
          setStatus({ type: "error", text: data.error ?? "Recovery failed." });
          return;
        }
        setStatus({
          type: "success",
          text: data.message ?? "Recovery email sent.",
        });
      }
    } catch {
      setStatus({
        type: "error",
        text: "Network error while contacting authentication service.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[520px] px-5 py-14 sm:px-7">
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-7 sm:p-8 shadow-soft">
        <div className="mb-6 text-center">
          <img
            src="/logos/brandora-monogram.svg"
            alt="BRANDORA"
            className="mx-auto mb-3 h-11 w-11"
          />
          <h1 className="font-heading text-2xl font-bold text-[#111111]">
            BRANDORA Account Access
          </h1>
          <p className="mt-1 text-[13.5px] text-[#6B7280]">
            Real Supabase Authentication with email verification, Google OAuth, and password reset.
          </p>
        </div>

        {!configured && (
          <div className="mb-5 rounded-xl border border-[#C9A45C]/45 bg-[#FAF6EE] px-3.5 py-2.5 text-xs text-[#6B532B]">
            Supabase credentials are not yet configured in <code>.env.local</code>. Requests return <code>503</code> until configured.
          </div>
        )}

        {/* Google OAuth Login */}
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={submitting}
          onClick={handleGoogleLogin}
          className="mb-5 w-full"
        >
          <span className="font-bold text-[#315CF5]">G</span>
          Continue with Google
        </Button>

        <div className="relative mb-5 flex items-center justify-center">
          <span className="h-px w-full bg-[#ECEEF2]" />
          <span className="bg-white px-3 text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
            Or with email
          </span>
          <span className="h-px w-full bg-[#ECEEF2]" />
        </div>

        <div
          role="tablist"
          aria-label="Authentication mode"
          className="mb-6 grid grid-cols-4 gap-1 rounded-xl bg-[#F5F6F8] p-1"
        >
          {(
            [
              ["login", "Login"],
              ["customer", "Customer"],
              ["brand", "Brand Owner"],
              ["recovery", "Recovery"],
            ] as [AuthMode, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              onClick={() => {
                setMode(id);
                setStatus({ type: "idle", text: "" });
                setShowResend(false);
              }}
              className={`rounded-lg py-2 text-xs font-medium transition-colors focus-ring ${
                mode === id
                  ? "bg-[#111111] text-white"
                  : "text-[#6B7280] hover:text-[#111111]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {(mode === "customer" || mode === "brand") && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[#111111]">
                Full Name *
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Julian Mercer"
                className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm focus:border-[#315CF5] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[#111111]">
              Email Address *
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm focus:border-[#315CF5] focus:outline-none"
            />
          </div>

          {mode !== "recovery" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[#111111]">
                Password *
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="h-10 w-full rounded-[10px] border border-[#E2E5EB] px-3 text-sm focus:border-[#315CF5] focus:outline-none"
              />
            </div>
          )}

          {status.type !== "idle" && (
            <div
              role="status"
              className={`rounded-lg px-3.5 py-2.5 text-xs ${
                status.type === "error"
                  ? "bg-red-50 text-red-700"
                  : "bg-emerald-50 text-emerald-800"
              }`}
            >
              <p>{status.text}</p>
              {showResend && (
                <button
                  type="button"
                  onClick={handleResendVerification}
                  className="mt-1.5 font-semibold text-[#315CF5] underline"
                >
                  Resend verification email
                </button>
              )}
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full"
            disabled={submitting}
          >
            {submitting
              ? "Please wait..."
              : mode === "login"
              ? "Sign In"
              : mode === "customer"
              ? "Create Customer Account"
              : mode === "brand"
              ? "Register Brand Owner"
              : "Send Recovery Link"}
          </Button>
        </form>
      </div>
    </div>
  );
}
