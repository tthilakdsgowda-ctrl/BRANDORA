"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Copy, Check, Gift, ShieldCheck, AlertTriangle, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { SocialShareBar } from "@/components/SocialShareBar";

interface ReferralEventRow {
  id: string;
  conversion_type: string;
  reward_cents: number;
  status: string;
  rejection_reason: string | null;
  created_at: string;
}

interface ReferralPayload {
  referralCode: string | null;
  referralLink: string | null;
  clicksCount: number;
  totalReferrals: number;
  qualifiedCount: number;
  rejectedFraudCount: number;
  totalRewardedCents: number;
  config?: {
    program_name: string;
    referrer_reward_cents: number;
    referee_reward_cents: number;
    currency: string;
    min_account_age_hours: number;
    max_rewards_per_user: number;
    require_verified_referee: boolean;
    is_active: boolean;
  } | null;
  history: ReferralEventRow[];
}

export default function ReferralDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<ReferralPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [redeemCode, setRedeemCode] = useState("");
  const [redeemMsg, setRedeemMsg] = useState<string | null>(null);
  const [redeemErr, setRedeemErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadReferrals = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/growth/referrals", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to load referral dashboard.");
        return;
      }
      setPayload(data);
    } catch {
      setError("Network error loading referral data.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) void loadReferrals();
  }, [authLoading, loadReferrals]);

  async function copyLink() {
    if (!payload?.referralLink) return;
    try {
      await navigator.clipboard.writeText(payload.referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setRedeemErr(null);
    setRedeemMsg(null);
    try {
      const res = await fetch("/api/growth/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "redeem",
          code: redeemCode.trim().toUpperCase(),
          conversionType: "registration",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRedeemErr(data.error ?? "Unable to apply referral code.");
        return;
      }
      setRedeemMsg(
        `Referral recorded with status "${data.event?.status ?? "pending"}".`
      );
      setRedeemCode("");
      await loadReferrals();
    } finally {
      setBusy(false);
    }
  }

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <Gift className="mx-auto h-10 w-10 text-[#C9A227]" />
        <h1 className="mt-4 font-heading text-2xl font-bold text-[#0F172A]">
          BRANDORA Referral Dashboard
        </h1>
        <p className="mt-2 text-sm text-[#6B7280]">
          Sign in to generate your unique referral code, share links, and track reward eligibility.
        </p>
        <Link
          href="/auth"
          className="mt-6 inline-block rounded-xl bg-[#0F172A] px-6 py-3 text-sm font-semibold text-white"
        >
          Sign In / Register
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <span className="text-xs font-semibold uppercase tracking-wider text-[#315CF5]">
          Member &amp; Brand Growth
        </span>
        <h1 className="mt-1 font-heading text-3xl font-bold text-[#0F172A]">
          Referral Program &amp; Rewards
        </h1>
        <p className="mt-1 text-sm text-[#6B7280]">
          Invite fellow shoppers or legitimate brands to BRANDORA. Self-referrals and duplicate
          device abuse are automatically rejected.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 rounded-2xl border border-[#E5E7EB] p-8 text-sm text-[#6B7280]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading referral metrics...</span>
        </div>
      ) : (
        payload && (
          <>
            {/* KPIs */}
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                <p className="text-xs text-[#6B7280]">Link Clicks</p>
                <p className="mt-1 font-heading text-2xl font-bold text-[#0F172A]">
                  {payload.clicksCount}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                <p className="text-xs text-[#6B7280]">Total Signups Referred</p>
                <p className="mt-1 font-heading text-2xl font-bold text-[#0F172A]">
                  {payload.totalReferrals}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                <p className="text-xs text-[#6B7280]">Qualified Referrals</p>
                <p className="mt-1 font-heading text-2xl font-bold text-emerald-700">
                  {payload.qualifiedCount}
                </p>
              </div>
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
                <p className="text-xs text-[#6B7280]">Earned Credit</p>
                <p className="mt-1 font-heading text-2xl font-bold text-[#0F172A]">
                  ${(payload.totalRewardedCents / 100).toFixed(2)}
                </p>
              </div>
            </div>

            {/* Code & Link */}
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                    Your Unique Referral Code
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#0F172A]">
                    {payload.referralCode ?? "Unavailable"}
                  </p>
                </div>
                {payload.config && (
                  <div className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-2.5 text-xs">
                    <span className="font-semibold text-[#0F172A]">Reward Rule: </span>
                    <span className="text-[#4B5563]">
                      ${(payload.config.referrer_reward_cents / 100).toFixed(2)} referrer · $
                      {(payload.config.referee_reward_cents / 100).toFixed(2)} friend · Cap{" "}
                      {payload.config.max_rewards_per_user}
                    </span>
                  </div>
                )}
              </div>

              {payload.referralLink && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={payload.referralLink}
                    className="flex-1 min-w-[220px] rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 font-mono text-xs text-[#0F172A]"
                  />
                  <button
                    type="button"
                    onClick={copyLink}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "Copied" : "Copy Referral Link"}
                  </button>
                </div>
              )}

              {payload.referralCode && (
                <SocialShareBar
                  path={`/auth?ref=${encodeURIComponent(payload.referralCode)}`}
                  title="Discover verified global brands on BRANDORA"
                />
              )}

              <div className="flex items-start gap-2 rounded-xl border border-[#E5E7EB] bg-white p-3.5 text-xs text-[#4B5563]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A227]" />
                <span>
                  <strong>Eligibility &amp; Fraud Protection:</strong> Referred accounts must meet
                  email verification checks, originate from independent devices/IPs, and comply with
                  Acceptable Use rules before credits unlock.
                </span>
              </div>
            </div>

            {/* Redeem an Invite Code */}
            <form
              onSubmit={handleRedeem}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-3"
            >
              <h2 className="font-heading text-base font-bold text-[#0F172A]">
                Have a Friend or Partner Referral Code?
              </h2>
              {redeemErr && <p className="text-xs text-rose-600">{redeemErr}</p>}
              {redeemMsg && <p className="text-xs text-emerald-700">{redeemMsg}</p>}
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={redeemCode}
                  onChange={(e) => setRedeemCode(e.target.value)}
                  placeholder="Enter code (e.g., BR-A1B2C3)"
                  className="rounded-lg border border-[#E5E7EB] px-3 py-2 font-mono text-xs uppercase"
                  required
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {busy ? "Checking..." : "Apply Code"}
                </button>
              </div>
            </form>

            {/* Referral History Table */}
            <div className="overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-white">
              <div className="border-b border-[#E5E7EB] px-5 py-3.5">
                <h2 className="font-heading text-base font-bold text-[#0F172A]">
                  Referral History
                </h2>
              </div>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F5F7FA] text-[11px] uppercase text-[#6B7280]">
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Milestone</th>
                    <th className="px-4 py-3">Reward</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {payload.history.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-[#6B7280]">
                        No referrals attributed to your code yet.
                      </td>
                    </tr>
                  ) : (
                    payload.history.map((row) => (
                      <tr key={row.id} className="border-b border-[#ECEEF2] last:border-none">
                        <td className="px-4 py-3">{row.created_at.slice(0, 10)}</td>
                        <td className="px-4 py-3 capitalize">{row.conversion_type.replace("_", " ")}</td>
                        <td className="px-4 py-3 font-semibold">
                          ${(row.reward_cents / 100).toFixed(2)}
                        </td>
                        <td className="px-4 py-3 font-mono">{row.status}</td>
                        <td className="px-4 py-3 text-[#6B7280]">{row.rejection_reason ?? "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )
      )}
    </div>
  );
}
