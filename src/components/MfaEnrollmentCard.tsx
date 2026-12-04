"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, KeyRound, Loader2, CheckCircle2, AlertTriangle, Trash2 } from "lucide-react";

interface TotpFactor {
  id: string;
  friendly_name?: string | null;
  status: string;
  created_at?: string;
}

export function MfaEnrollmentCard() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [factors, setFactors] = useState<TotpFactor[]>([]);
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [enrollData, setEnrollData] = useState<{
    factorId: string;
    qrCode: string | null;
    secret: string | null;
  } | null>(null);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refreshFactors() {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/mfa", { cache: "no-store" });
      if (!res.ok) {
        setLoading(false);
        return;
      }
      const data = await res.json();
      setFactors(Array.isArray(data.totpFactors) ? data.totpFactors : []);
      setMfaEnabled(Boolean(data.mfaEnabled));
    } catch {
      // Ignore unconfigured preview environment errors
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshFactors();
  }, []);

  async function handleStartEnroll() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "enroll" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to initialize 2FA setup.");
        return;
      }
      setEnrollData({
        factorId: data.factorId,
        qrCode: data.qrCode ?? null,
        secret: data.secret ?? null,
      });
    } catch {
      setError("Network error initializing 2FA setup.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyEnroll(e: React.FormEvent) {
    e.preventDefault();
    if (!enrollData?.factorId || code.trim().length < 6) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          factorId: enrollData.factorId,
          code: code.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Invalid verification code.");
        return;
      }
      setEnrollData(null);
      setCode("");
      setMessage("Two-Factor Authentication (TOTP) is now active on your account.");
      await refreshFactors();
    } catch {
      setError("Network error verifying 2FA code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleUnenroll(factorId: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unenroll", factorId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not disable 2FA factor.");
        return;
      }
      setMessage("Authenticator factor removed.");
      await refreshFactors();
    } catch {
      setError("Network error removing 2FA factor.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-lg bg-[#F5F7FA] p-2.5 text-[#0F172A]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-heading text-base font-semibold text-[#0F172A]">
                Two-Factor Authentication (Optional TOTP)
              </h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  mfaEnabled
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-[#F5F7FA] text-[#6B7280]"
                }`}
              >
                {mfaEnabled ? "Enabled" : "Not Enabled"}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
              Add an authenticator app (Google Authenticator, 1Password, Authy) for stronger
              account and financial security.
            </p>
          </div>
        </div>

        {!enrollData && (
          <button
            type="button"
            disabled={busy || loading}
            onClick={handleStartEnroll}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#1E293B] disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
            {mfaEnabled ? "Add Another Authenticator" : "Enable 2FA"}
          </button>
        )}
      </div>

      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {enrollData && (
        <form onSubmit={handleVerifyEnroll} className="mt-5 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-4">
          <p className="text-xs font-semibold text-[#0F172A]">
            Step 1: Scan this QR code in your authenticator app (or enter the setup secret manually)
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-5">
            {enrollData.qrCode && (
              <div className="rounded-lg border border-[#E5E7EB] bg-white p-2">
                {/* Supabase returns an SVG data URI for TOTP enrollment */}
                <img
                  src={enrollData.qrCode}
                  alt="TOTP QR code"
                  className="h-32 w-32 object-contain"
                />
              </div>
            )}
            <div className="min-w-[220px] flex-1 space-y-2">
              {enrollData.secret && (
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
                    Manual Setup Key
                  </span>
                  <p className="mt-1 break-all rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 font-mono text-xs text-[#0F172A]">
                    {enrollData.secret}
                  </p>
                </div>
              )}
              <div>
                <label className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
                  Step 2: Enter 6-Digit Verification Code
                </label>
                <div className="mt-1 flex flex-wrap gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={8}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="123456"
                    className="w-36 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                    required
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-[#C9A227] px-4 py-2 text-xs font-semibold text-[#0F172A] hover:opacity-95 disabled:opacity-50"
                  >
                    {busy ? "Verifying..." : "Verify & Activate"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEnrollData(null);
                      setCode("");
                    }}
                    className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-[#6B7280] hover:text-[#0F172A]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      )}

      {!loading && factors.length > 0 && (
        <div className="mt-4 space-y-2 border-t border-[#E5E7EB] pt-4">
          <p className="text-xs font-medium text-[#6B7280]">Enrolled Authenticators</p>
          {factors.map((factor) => (
            <div
              key={factor.id}
              className="flex items-center justify-between rounded-lg border border-[#E5E7EB] px-3 py-2 text-xs"
            >
              <div>
                <span className="font-medium text-[#0F172A]">
                  {factor.friendly_name || "BRANDORA Authenticator"}
                </span>
                <span className="ml-2 rounded bg-[#F5F7FA] px-2 py-0.5 text-[11px] text-[#6B7280]">
                  {factor.status}
                </span>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleUnenroll(factor.id)}
                className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
