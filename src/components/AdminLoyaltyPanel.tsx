"use client";

import { useCallback, useEffect, useState } from "react";
import { Award, AlertTriangle, Gift, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface AdminLoyaltyPanelProps {
  onNotice?: (notice: { type: "info" | "error"; text: string }) => void;
}

export function AdminLoyaltyPanel({ onNotice }: AdminLoyaltyPanelProps) {
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [rules, setRules] = useState<Array<Record<string, unknown>>>([]);
  const [campaigns, setCampaigns] = useState<Array<Record<string, unknown>>>([]);
  const [accounts, setAccounts] = useState<Array<Record<string, unknown>>>([]);
  const [transactions, setTransactions] = useState<Array<Record<string, unknown>>>([]);
  const [suspicious, setSuspicious] = useState<Array<{ userId: string; claimsLast24h: number }>>([]);
  const [analytics, setAnalytics] = useState<{
    returningCustomers: number;
    followedBrands: number;
    savedProducts: number;
    collectionsCreated: number;
    notificationReadRatePercent: number;
    loyaltyParticipants: number;
    repeatSessions: number;
  } | null>(null);

  const [ruleDrafts, setRuleDrafts] = useState<Record<string, string>>({});
  const [campKey, setCampKey] = useState("");
  const [campTitle, setCampTitle] = useState("");
  const [campDesc, setCampDesc] = useState("");
  const [campPoints, setCampPoints] = useState("10");

  function notify(type: "info" | "error", text: string) {
    if (onNotice) onNotice({ type, text });
  }

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/rewards", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setRules(d.rules ?? []);
        setCampaigns(d.campaigns ?? []);
        setAccounts(d.accounts ?? []);
        setTransactions(d.transactions ?? []);
        setSuspicious(d.suspiciousUsers ?? []);
        setAnalytics(d.analytics ?? null);
        const rMap: Record<string, string> = {};
        for (const r of d.rules ?? []) {
          rMap[r.rule_key] = String(r.points_value ?? 0);
        }
        setRuleDrafts(rMap);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function mutateLoyalty(payload: Record<string, unknown>, okMsg: string) {
    setBusyId(String(payload.ruleKey ?? payload.userId ?? payload.campaignKey ?? "busy"));
    try {
      const res = await fetch("/api/admin/rewards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) {
        notify("error", d.error ?? "Loyalty update failed.");
        return;
      }
      notify("info", okMsg);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8 text-xs">
      {/* 1. Customer Retention Analytics */}
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-[#111111]">
              <TrendingUp className="h-5 w-5 text-[#315CF5]" />
              Customer Engagement, Retention &amp; Loyalty Analytics
            </h2>
            <p className="text-[#6B7280]">
              Privacy-safe PostgreSQL metrics across returning sessions, follows, wishlists,
              collections, and immutable loyalty transactions.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh Retention Metrics"}
          </Button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {[
            { label: "Returning Customers", val: analytics?.returningCustomers ?? 0 },
            { label: "Followed Brands", val: analytics?.followedBrands ?? 0 },
            { label: "Saved Products", val: analytics?.savedProducts ?? 0 },
            { label: "Collections Created", val: analytics?.collectionsCreated ?? 0 },
            { label: "Notif Read Rate", val: `${analytics?.notificationReadRatePercent ?? 0}%` },
            { label: "Loyalty Accounts", val: analytics?.loyaltyParticipants ?? 0 },
            { label: "Repeat Sessions", val: analytics?.repeatSessions ?? 0 },
          ].map((k) => (
            <div key={k.label} className="rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3.5">
              <p className="text-[11px] text-[#6B7280]">{k.label}</p>
              <p className="mt-1 font-heading text-xl font-bold text-[#0F172A]">{k.val}</p>
            </div>
          ))}
        </div>
      </div>

      {suspicious.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4" />
            Suspicious High-Velocity Reward Accumulation (24h)
          </p>
          <ul className="mt-1 space-y-0.5 font-mono text-[11px]">
            {suspicious.map((s) => (
              <li key={s.userId}>User {s.userId}: {s.claimsLast24h} reward claims in 24h</li>
            ))}
          </ul>
        </div>
      )}

      {/* 2. Reward Rules & Campaign Management */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-3">
          <h3 className="flex items-center gap-2 font-heading text-sm font-bold">
            <Award className="h-4 w-4 text-[#C9A227]" />
            Configurable Loyalty Rules
          </h3>
          {rules.map((r) => (
            <div key={String(r.rule_key)} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] p-3">
              <div>
                <p className="font-semibold text-[#0F172A]">{String(r.display_name)}</p>
                <p className="font-mono text-[11px] text-[#6B7280]">{String(r.rule_key)}</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  value={ruleDrafts[String(r.rule_key)] ?? String(r.points_value)}
                  onChange={(e) =>
                    setRuleDrafts((prev) => ({ ...prev, [String(r.rule_key)]: e.target.value }))
                  }
                  className="w-20 rounded border border-[#E2E5EB] px-2 py-1"
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyId === String(r.rule_key)}
                  onClick={() =>
                    void mutateLoyalty(
                      {
                        target: "rule",
                        ruleKey: r.rule_key,
                        pointsValue: Number(ruleDrafts[String(r.rule_key)] ?? r.points_value),
                      },
                      `Updated points for ${r.display_name}`
                    )
                  }
                >
                  Save
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-4">
          <h3 className="flex items-center gap-2 font-heading text-sm font-bold">
            <Gift className="h-4 w-4 text-[#315CF5]" />
            Bonus Loyalty Campaigns ({campaigns.length})
          </h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void mutateLoyalty(
                {
                  target: "campaign",
                  campaignKey: campKey,
                  title: campTitle,
                  description: campDesc,
                  pointsReward: Number(campPoints) || 10,
                  isActive: true,
                },
                "Campaign saved."
              );
              setCampKey("");
              setCampTitle("");
              setCampDesc("");
            }}
            className="grid grid-cols-2 gap-2"
          >
            <input required value={campKey} onChange={(e) => setCampKey(e.target.value)} placeholder="campaign_key" className="rounded border border-[#E2E5EB] px-2.5 py-1.5 font-mono" />
            <input required value={campTitle} onChange={(e) => setCampTitle(e.target.value)} placeholder="Campaign Title" className="rounded border border-[#E2E5EB] px-2.5 py-1.5" />
            <input value={campDesc} onChange={(e) => setCampDesc(e.target.value)} placeholder="Description" className="rounded border border-[#E2E5EB] px-2.5 py-1.5" />
            <input type="number" min={1} value={campPoints} onChange={(e) => setCampPoints(e.target.value)} placeholder="Points" className="rounded border border-[#E2E5EB] px-2.5 py-1.5" />
            <div className="col-span-2">
              <Button type="submit" size="sm" variant="primary">Create / Update Campaign</Button>
            </div>
          </form>

          <div className="space-y-2 border-t border-[#E5E7EB] pt-3">
            {campaigns.map((c) => (
              <div key={String(c.id)} className="flex items-center justify-between rounded-lg border border-[#E5E7EB] px-3 py-2">
                <span><strong>{String(c.title)}</strong> (+{String(c.points_reward)} pts)</span>
                <span className="font-mono">{c.is_active ? "active" : "paused"}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Loyalty Accounts Suspension & Immutable Ledger */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-2">
          <h3 className="font-heading text-sm font-bold">Customer Loyalty Accounts ({accounts.length})</h3>
          {accounts.map((acc) => {
            const prof = acc.profiles as { email?: string; full_name?: string } | null;
            return (
              <div key={String(acc.user_id)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] p-3">
                <div>
                  <p className="font-semibold">{prof?.full_name || prof?.email || String(acc.user_id)}</p>
                  <p className="text-[#6B7280]">
                    Balance: <strong>{String(acc.points_balance)}</strong> · {acc.is_suspended ? "SUSPENDED" : "Active"}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyId === String(acc.user_id)}
                  onClick={() =>
                    void mutateLoyalty(
                      {
                        target: "account",
                        userId: acc.user_id,
                        isSuspended: !acc.is_suspended,
                        reason: "Loyalty moderation review",
                      },
                      acc.is_suspended ? "Account restored" : "Loyalty privileges suspended"
                    )
                  }
                >
                  {acc.is_suspended ? "Restore" : "Suspend"}
                </Button>
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 space-y-2">
          <h3 className="font-heading text-sm font-bold">Recent Immutable Ledger Transactions ({transactions.length})</h3>
          <div className="max-h-72 space-y-1.5 overflow-y-auto">
            {transactions.map((t) => (
              <div key={String(t.id)} className="flex justify-between border-b border-[#ECEEF2] py-1.5">
                <span>
                  <strong>{String(t.rule_key)}</strong> ({Number(t.points_delta) > 0 ? `+${t.points_delta}` : t.points_delta})
                </span>
                <span className="font-mono text-[#6B7280]">{String(t.created_at).slice(0, 10)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
