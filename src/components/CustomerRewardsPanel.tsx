"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  BellRing,
  CheckCircle2,
  AlertTriangle,
  Gift,
  Globe2,
  Lock,
  Share2,
  Tag,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

export function CustomerRewardsPanel() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: "info" | "error"; text: string } | null>(null);

  const [account, setAccount] = useState<{
    points_balance: number;
    lifetime_earned: number;
    lifetime_redeemed: number;
    is_suspended: boolean;
  } | null>(null);
  const [transactions, setTransactions] = useState<Array<Record<string, unknown>>>([]);
  const [rules, setRules] = useState<Array<Record<string, unknown>>>([]);
  const [campaigns, setCampaigns] = useState<Array<Record<string, unknown>>>([]);
  const [rewards, setRewards] = useState<Array<Record<string, unknown>>>([]);

  const [priceAlerts, setPriceAlerts] = useState<Array<Record<string, unknown>>>([]);
  const [priceHistory, setPriceHistory] = useState<Array<Record<string, unknown>>>([]);
  const [collections, setCollections] = useState<Array<Record<string, unknown>>>([]);

  // Survey State
  const [rating, setRating] = useState("5");
  const [helpfulFeatures, setHelpfulFeatures] = useState("Verified store links & price alerts");
  const [comments, setComments] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rewRes, paRes, colRes] = await Promise.all([
        fetch("/api/rewards", { cache: "no-store" }),
        fetch("/api/customer/price-alerts", { cache: "no-store" }),
        fetch("/api/customer/collections", { cache: "no-store" }),
      ]);
      if (rewRes.ok) {
        const d = await rewRes.json();
        setAccount(d.account ?? null);
        setTransactions(d.transactions ?? []);
        setRules(d.rules ?? []);
        setCampaigns(d.campaigns ?? []);
        setRewards(d.rewards ?? []);
      }
      if (paRes.ok) {
        const p = await paRes.json();
        setPriceAlerts(p.alerts ?? []);
        setPriceHistory(p.priceHistory ?? []);
      }
      if (colRes.ok) {
        const c = await colRes.json();
        setCollections(c.collections ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function callRewardsPost(body: Record<string, unknown>, okMsg: string) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/rewards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: d.error ?? "Action could not be completed." });
        return;
      }
      setNotice({ type: "info", text: okMsg });
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function toggleCollectionVisibility(colId: string, makePublic: boolean) {
    setBusy(true);
    try {
      const res = await fetch("/api/customer/collections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collectionId: colId, isPublic: makePublic }),
      });
      if (res.ok) {
        setNotice({
          type: "info",
          text: makePublic ? "Collection set to Public & shareable." : "Collection set to Private.",
        });
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  }

  async function togglePriceAlert(alertId: string, isActive: boolean) {
    setBusy(true);
    try {
      const res = await fetch("/api/customer/price-alerts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: alertId, isActive }),
      });
      if (res.ok) {
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8 text-xs">
      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 ${
            notice.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {notice.type === "error" ? (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* 1. Loyalty Wallet KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#E2E5EB] bg-[#0F172A] p-6 text-white">
          <p className="flex items-center gap-1.5 text-[#CBD5E1]">
            <Award className="h-4 w-4 text-[#C9A227]" />
            Available BRANDORA Points
          </p>
          <p className="mt-2 font-heading text-3xl font-bold">
            {loading ? "—" : account?.points_balance ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[#9CA3AF]">
            {account?.is_suspended ? "Account Suspended" : "Verified Server-Validated Ledger"}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
          <p className="text-[#6B7280]">Lifetime Points Earned</p>
          <p className="mt-2 font-heading text-3xl font-bold text-[#0F172A]">
            {account?.lifetime_earned ?? 0}
          </p>
          <Button
            size="sm"
            variant="outline"
            className="mt-3"
            disabled={busy}
            onClick={() =>
              void callRewardsPost(
                { action: "claim_profile_completion" },
                "Profile completion reward processed!"
              )
            }
          >
            Claim Profile Completion (+20 pts)
          </Button>
        </div>
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
          <p className="text-[#6B7280]">Lifetime Redeemed</p>
          <p className="mt-2 font-heading text-3xl font-bold text-[#315CF5]">
            {account?.lifetime_redeemed ?? 0}
          </p>
          <Link href="/dashboard/referrals" className="mt-3 inline-block font-semibold text-[#315CF5] underline">
            Invite Friends (+50 pts per eligible referral) →
          </Link>
        </div>
      </div>

      {/* 2. Earn via Campaigns & Feedback Survey + Redeem Perks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-4">
          <h3 className="flex items-center gap-2 font-heading text-base font-bold text-[#111111]">
            <Gift className="h-4 w-4 text-[#C9A227]" />
            Active Campaigns &amp; Discovery Survey
          </h3>
          {campaigns.map((c) => (
            <div key={String(c.id)} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] p-3">
              <div>
                <p className="font-semibold text-[#0F172A]">
                  {String(c.title)} (+{String(c.points_reward)} pts)
                </p>
                <p className="text-[#6B7280]">{String(c.description)}</p>
              </div>
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                onClick={() =>
                  void callRewardsPost(
                    { action: "participate_campaign", campaignKey: c.campaign_key },
                    `Claimed ${c.points_reward} points for ${c.title}!`
                  )
                }
              >
                Participate
              </Button>
            </div>
          ))}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void callRewardsPost(
                {
                  action: "submit_survey",
                  rating: Number(rating),
                  helpfulFeatures,
                  comments,
                },
                "Feedback survey submitted!"
              );
            }}
            className="space-y-2.5 border-t border-[#E5E7EB] pt-4"
          >
            <p className="font-semibold text-[#0F172A]">Quick Customer Survey (+10 pts)</p>
            <div className="grid grid-cols-2 gap-2">
              <select value={rating} onChange={(e) => setRating(e.target.value)} className="rounded-lg border border-[#E2E5EB] bg-white px-2.5 py-1.5">
                <option value="5">5 - Excellent</option>
                <option value="4">4 - Good</option>
                <option value="3">3 - Fair</option>
                <option value="2">2 - Needs Work</option>
                <option value="1">1 - Poor</option>
              </select>
              <input value={helpfulFeatures} onChange={(e) => setHelpfulFeatures(e.target.value)} placeholder="Most helpful feature" className="rounded-lg border border-[#E2E5EB] px-2.5 py-1.5" />
            </div>
            <input value={comments} onChange={(e) => setComments(e.target.value)} placeholder="Optional suggestions..." className="w-full rounded-lg border border-[#E2E5EB] px-2.5 py-1.5" />
            <Button type="submit" size="sm" variant="outline" disabled={busy}>
              Submit Survey
            </Button>
          </form>
        </div>

        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-3">
          <h3 className="font-heading text-base font-bold text-[#111111]">
            Redeemable BRANDORA Perks &amp; Earning Rules
          </h3>
          {rewards.map((rw) => (
            <div key={String(rw.reward_key)} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] p-3">
              <div>
                <p className="font-semibold">{String(rw.title)} ({String(rw.points_cost)} pts)</p>
                <p className="text-[#6B7280]">{String(rw.description)}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void callRewardsPost(
                    { action: "redeem", rewardKey: rw.reward_key },
                    `Redeemed "${rw.title}"!`
                  )
                }
              >
                Redeem
              </Button>
            </div>
          ))}

          <div className="border-t border-[#E5E7EB] pt-3 space-y-1">
            <p className="font-semibold text-[#6B7280]">Current Earning Rules:</p>
            {rules
              .filter((r) => Number(r.points_value ?? 0) > 0)
              .map((r) => (
                <p key={String(r.rule_key)}>
                  • {String(r.display_name)}: <strong>+{String(r.points_value)} pts</strong> (expires {String(r.expiry_days)}d)
                </p>
              ))}
          </div>
        </div>
      </div>

      {/* 3. Saved Collection Visibility & Public Share Links */}
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-3">
        <h3 className="flex items-center gap-2 font-heading text-base font-bold text-[#111111]">
          <Share2 className="h-4 w-4 text-[#315CF5]" />
          Collection Visibility &amp; Sharing ({collections.length})
        </h3>
        {collections.length === 0 ? (
          <p className="text-[#6B7280]">Create a collection in the Collections tab to toggle public sharing.</p>
        ) : (
          collections.map((c) => {
            const isPublic = Boolean(c.is_public);
            const shareSlug = c.share_slug ? String(c.share_slug) : null;
            return (
              <div key={String(c.id)} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] p-3">
                <div>
                  <p className="font-semibold text-[#0F172A]">{String(c.name)}</p>
                  <p className="flex items-center gap-1 text-[#6B7280]">
                    {isPublic ? <Globe2 className="h-3 w-3 text-emerald-600" /> : <Lock className="h-3 w-3" />}
                    {isPublic && shareSlug ? (
                      <Link href={`/collections/${shareSlug}`} className="underline text-[#315CF5]">
                        /collections/{shareSlug}
                      </Link>
                    ) : (
                      "Private collection"
                    )}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void toggleCollectionVisibility(String(c.id), !isPublic)}
                >
                  {isPublic ? "Make Private" : "Make Public & Share"}
                </Button>
              </div>
            );
          })
        )}
      </div>

      {/* 4. Price Alert Monitor & Verified Price Drop History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-3">
          <h3 className="flex items-center gap-2 font-heading text-base font-bold text-[#111111]">
            <BellRing className="h-4 w-4 text-[#C9A227]" />
            Saved Product Price &amp; Availability Alerts ({priceAlerts.length})
          </h3>
          {priceAlerts.length === 0 ? (
            <p className="text-[#6B7280]">Save any verified product to track real price changes and stock updates.</p>
          ) : (
            priceAlerts.map((a) => {
              const p = a.product as { title?: string; price_cents?: number; currency?: string; availability?: string } | null;
              return (
                <div key={String(a.id)} className="flex items-center justify-between rounded-xl border border-[#E5E7EB] p-3">
                  <div>
                    <p className="font-semibold">{p?.title ?? "Saved Product"}</p>
                    <p className="text-[#6B7280]">
                      Current: ${((p?.price_cents ?? 0) / 100).toFixed(2)} {p?.currency ?? "USD"} · {p?.availability ?? "in_stock"}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => void togglePriceAlert(String(a.id), !a.is_active)}>
                    {a.is_active ? "Pause Alert" : "Resume Alert"}
                  </Button>
                </div>
              );
            })
          )}
        </div>

        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-3">
          <h3 className="flex items-center gap-2 font-heading text-base font-bold text-[#111111]">
            <Tag className="h-4 w-4 text-[#315CF5]" />
            Verified Price History ({priceHistory.length})
          </h3>
          {priceHistory.length === 0 ? (
            <p className="text-[#6B7280]">No verified price drops logged on your watched items yet.</p>
          ) : (
            priceHistory.slice(0, 8).map((h) => (
              <div key={String(h.id)} className="flex justify-between border-b border-[#ECEEF2] pb-2">
                <span>
                  ${(Number(h.previous_price_cents ?? 0) / 100).toFixed(2)} →{" "}
                  <strong>${(Number(h.new_price_cents ?? 0) / 100).toFixed(2)}</strong>
                </span>
                <span className="text-[#6B7280]">{String(h.synced_at).slice(0, 10)}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 5. Immutable Points History */}
      <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
        <div className="border-b border-[#E2E5EB] px-5 py-3.5 font-heading text-sm font-bold">
          Immutable Loyalty Points Transaction History
        </div>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] uppercase text-[#6B7280]">
              <th className="px-4 py-2.5">Date</th>
              <th className="px-4 py-2.5">Rule / Notes</th>
              <th className="px-4 py-2.5">Points</th>
              <th className="px-4 py-2.5">Balance After</th>
              <th className="px-4 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {transactions.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-[#6B7280]">
                  No loyalty points transactions recorded yet.
                </td>
              </tr>
            ) : (
              transactions.map((tx) => (
                <tr key={String(tx.id)} className="border-b border-[#ECEEF2] last:border-none">
                  <td className="px-4 py-2.5">{String(tx.created_at).slice(0, 10)}</td>
                  <td className="px-4 py-2.5">{String(tx.notes)}</td>
                  <td className="px-4 py-2.5 font-semibold">
                    {Number(tx.points_delta) > 0 ? `+${tx.points_delta}` : tx.points_delta}
                  </td>
                  <td className="px-4 py-2.5">{String(tx.balance_after)}</td>
                  <td className="px-4 py-2.5 font-mono">{String(tx.status)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
