"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  FlaskConical,
  Gift,
  Handshake,
  Mail,
} from "lucide-react";
import { Button } from "@/components/ui/Button";

interface GrowthKpis {
  websiteVisitors: number;
  customerRegistrations: number;
  brandRegistrations: number;
  verifiedBrands: number;
  productViews: number;
  outboundClicks: number;
  advertisingEnquiries: number;
  paidAdvertisers: number;
  referralConversions: number;
  partnershipApplications: number;
  activeNewsletterSubscribers: number;
}

interface PartnershipApp {
  id: string;
  business_name: string;
  website: string;
  contact_person: string;
  business_email: string;
  country: string;
  partnership_type: string;
  proposal: string;
  status: string;
  created_at: string;
}

interface ReferralEvent {
  id: string;
  referrer_id: string;
  conversion_type: string;
  reward_cents: number;
  status: string;
  rejection_reason: string | null;
  created_at: string;
}

interface GrowthExperiment {
  id: string;
  experiment_key: string;
  name: string;
  hypothesis: string;
  target_route: string;
  channel: string;
  status: string;
  variantBreakdown?: Array<{
    key: string;
    label: string;
    views: number;
    conversions: number;
    conversionRatePercent: number;
  }>;
}

interface EmailTemplate {
  template_key: string;
  subject: string;
  body_markdown: string;
  category: string;
}

interface AdminGrowthPanelProps {
  onNotice?: (notice: { type: "info" | "error"; text: string }) => void;
}

export function AdminGrowthPanel({ onNotice }: AdminGrowthPanelProps) {
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [kpis, setKpis] = useState<GrowthKpis | null>(null);
  const [attribution, setAttribution] = useState<
    Array<{ source: string; campaign: string; visits: number; conversions: number }>
  >([]);
  const [countries, setCountries] = useState<
    Array<{ country: string; brands: number; visits: number }>
  >([]);

  const [refConfig, setRefConfig] = useState<{
    referrer_reward_cents: number;
    referee_reward_cents: number;
    max_rewards_per_user: number;
    is_active: boolean;
  } | null>(null);
  const [refEvents, setRefEvents] = useState<ReferralEvent[]>([]);
  const [referrerDollars, setReferrerDollars] = useState("10");
  const [refereeDollars, setRefereeDollars] = useState("5");
  const [refCap, setRefCap] = useState("25");

  const [partnerships, setPartnerships] = useState<PartnershipApp[]>([]);
  const [experiments, setExperiments] = useState<GrowthExperiment[]>([]);
  const [expKey, setExpKey] = useState("");
  const [expName, setExpName] = useState("");
  const [expRoute, setExpRoute] = useState("/explore/fashion-discovery");
  const [expChannel, setExpChannel] = useState("organic");

  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [subStats, setSubStats] = useState<{ activeConsented: number; unsubscribed: number } | null>(
    null
  );

  // Editorial content publisher form (posts to existing /api/admin/content)
  const [edType, setEdType] = useState("article");
  const [edTitle, setEdTitle] = useState("");
  const [edSubtitle, setEdSubtitle] = useState("");
  const [edBody, setEdBody] = useState("");
  const [edCountry, setEdCountry] = useState("GLOBAL");

  function notify(type: "info" | "error", text: string) {
    if (onNotice) onNotice({ type, text });
  }

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [anaRes, refRes, partRes, expRes, emRes] = await Promise.all([
        fetch("/api/growth/analytics?days=30", { cache: "no-store" }),
        fetch("/api/growth/referrals?scope=admin", { cache: "no-store" }),
        fetch("/api/growth/partnerships", { cache: "no-store" }),
        fetch("/api/growth/experiments", { cache: "no-store" }),
        fetch("/api/growth/emails", { cache: "no-store" }),
      ]);

      if (anaRes.ok) {
        const a = await anaRes.json();
        setKpis(a.kpis ?? null);
        setAttribution(a.attribution ?? []);
        setCountries(a.countries ?? []);
      }
      if (refRes.ok) {
        const r = await refRes.json();
        setRefConfig(r.config ?? null);
        if (r.config) {
          setReferrerDollars(String(Math.round((r.config.referrer_reward_cents ?? 1000) / 100)));
          setRefereeDollars(String(Math.round((r.config.referee_reward_cents ?? 500) / 100)));
          setRefCap(String(r.config.max_rewards_per_user ?? 25));
        }
        setRefEvents(r.events ?? []);
      }
      if (partRes.ok) {
        const p = await partRes.json();
        setPartnerships(p.applications ?? []);
      }
      if (expRes.ok) {
        const ex = await expRes.json();
        setExperiments(ex.experiments ?? []);
      }
      if (emRes.ok) {
        const em = await emRes.json();
        setTemplates(em.templates ?? []);
        setSubStats(em.subscriberStats ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function saveReferralConfig(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("ref-config");
    try {
      const res = await fetch("/api/growth/referrals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "config",
          referrerRewardCents: Math.round(Number(referrerDollars || 0) * 100),
          refereeRewardCents: Math.round(Number(refereeDollars || 0) * 100),
          maxRewardsPerUser: Number(refCap || 25),
          isActive: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("error", data.error ?? "Failed to update referral rules.");
        return;
      }
      notify("info", "Referral reward rules saved.");
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function updateReferralEvent(eventId: string, status: "qualified" | "rewarded" | "rejected_fraud") {
    setBusyId(eventId);
    try {
      const res = await fetch("/api/growth/referrals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: "event", eventId, status }),
      });
      if (!res.ok) {
        notify("error", "Failed to update referral status.");
        return;
      }
      notify("info", `Referral marked ${status}.`);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function updatePartnership(id: string, status: "under_review" | "approved" | "declined") {
    setBusyId(id);
    try {
      const res = await fetch("/api/growth/partnerships", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) {
        notify("error", "Failed to update partnership status.");
        return;
      }
      notify("info", `Partnership application marked ${status}.`);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function createExperiment(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("new-exp");
    try {
      const res = await fetch("/api/growth/experiments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          experimentKey: expKey,
          name: expName,
          targetRoute: expRoute,
          channel: expChannel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("error", data.error ?? "Unable to create experiment.");
        return;
      }
      setExpKey("");
      setExpName("");
      notify("info", "Growth experiment launched.");
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function publishEditorial(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("editorial");
    try {
      const res = await fetch("/api/admin/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "content",
          contentType: edType,
          title: edTitle,
          subtitle: edSubtitle,
          body: edBody,
          countryCode: edCountry,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("error", data.error ?? "Failed to publish editorial entry.");
        return;
      }
      setEdTitle("");
      setEdSubtitle("");
      setEdBody("");
      notify("info", "Editorial piece published to platform_content & /guides.");
    } finally {
      setBusyId(null);
    }
  }

  async function queueNewsletterCampaign() {
    setBusyId("email-queue");
    try {
      const res = await fetch("/api/growth/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateKey: "customer_newsletter" }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("error", data.error ?? "Failed to queue newsletter.");
        return;
      }
      notify("info", `Queued ${data.queuedCount ?? 0} consented newsletter dispatches.`);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8">
      {/* 1. Real Marketing Analytics & Campaign Attribution */}
      <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-[#111111]">
              <BarChart3 className="h-5 w-5 text-[#315CF5]" />
              Live Marketing Telemetry (30-Day Window, Non-Fabricated)
            </h2>
            <p className="text-xs text-[#6B7280]">
              Aggregated directly from PostgreSQL registrations, discovery events, ad campaigns,
              referrals, and UTM attribution rows.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh Metrics"}
          </Button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 text-xs">
          {[
            { label: "Website Visitors", val: kpis?.websiteVisitors ?? 0 },
            { label: "Customer Signups", val: kpis?.customerRegistrations ?? 0 },
            { label: "Brand Registrations", val: kpis?.brandRegistrations ?? 0 },
            { label: "Verified Brands", val: kpis?.verifiedBrands ?? 0 },
            { label: "Product Views", val: kpis?.productViews ?? 0 },
            { label: "Outbound Clicks", val: kpis?.outboundClicks ?? 0 },
            { label: "Ad Enquiries", val: kpis?.advertisingEnquiries ?? 0 },
            { label: "Paid Advertisers", val: kpis?.paidAdvertisers ?? 0 },
            { label: "Referral Conversions", val: kpis?.referralConversions ?? 0 },
            { label: "Consented Subscribers", val: kpis?.activeNewsletterSubscribers ?? 0 },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3.5">
              <p className="text-[11px] text-[#6B7280]">{item.label}</p>
              <p className="mt-1 font-heading text-xl font-bold text-[#0F172A]">{item.val}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
          <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
            <div className="border-b border-[#E5E7EB] bg-[#F5F7FA] px-4 py-2.5 font-semibold">
              Campaign Attribution (UTM Source / Campaign)
            </div>
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[11px] text-[#6B7280]">
                  <th className="px-3 py-2">Source / Campaign</th>
                  <th className="px-3 py-2">Visits</th>
                  <th className="px-3 py-2">Conversions</th>
                </tr>
              </thead>
              <tbody>
                {attribution.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-4 text-center text-[#6B7280]">
                      No UTM attribution events recorded yet.
                    </td>
                  </tr>
                ) : (
                  attribution.map((row) => (
                    <tr key={`${row.source}-${row.campaign}`} className="border-b border-[#ECEEF2] last:border-none">
                      <td className="px-3 py-2 font-medium">{row.source} / {row.campaign}</td>
                      <td className="px-3 py-2">{row.visits}</td>
                      <td className="px-3 py-2 font-semibold">{row.conversions}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
            <div className="border-b border-[#E5E7EB] bg-[#F5F7FA] px-4 py-2.5 font-semibold">
              International Country Breakdown
            </div>
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E5E7EB] text-[11px] text-[#6B7280]">
                  <th className="px-3 py-2">Country / Market</th>
                  <th className="px-3 py-2">Registered Brands</th>
                  <th className="px-3 py-2">Tracked Visits</th>
                </tr>
              </thead>
              <tbody>
                {countries.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-4 text-center text-[#6B7280]">
                      No regional country data recorded yet.
                    </td>
                  </tr>
                ) : (
                  countries.map((c) => (
                    <tr key={c.country} className="border-b border-[#ECEEF2] last:border-none">
                      <td className="px-3 py-2 font-medium">{c.country}</td>
                      <td className="px-3 py-2">{c.brands}</td>
                      <td className="px-3 py-2">{c.visits}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 2. Referral Config & Fraud Moderation */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form onSubmit={saveReferralConfig} className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-6 text-xs">
          <h3 className="flex items-center gap-2 font-heading text-base font-bold text-[#111111]">
            <Gift className="h-4 w-4 text-[#C9A227]" />
            Referral Rewards Configuration ({refConfig?.is_active ? "Active" : "Default"})
          </h3>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] text-[#6B7280]">Referrer ($)</label>
              <input
                type="number"
                value={referrerDollars}
                onChange={(e) => setReferrerDollars(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E5EB] px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#6B7280]">Friend ($)</label>
              <input
                type="number"
                value={refereeDollars}
                onChange={(e) => setRefereeDollars(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E5EB] px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#6B7280]">Max Cap</label>
              <input
                type="number"
                value={refCap}
                onChange={(e) => setRefCap(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E5EB] px-2.5 py-1.5"
              />
            </div>
          </div>
          <Button type="submit" size="sm" variant="primary" disabled={busyId === "ref-config"}>
            {busyId === "ref-config" ? "Saving..." : "Save Referral Rules"}
          </Button>

          <div className="mt-4 max-h-48 space-y-2 overflow-y-auto border-t border-[#E5E7EB] pt-3">
            {refEvents.length === 0 ? (
              <p className="text-[#6B7280]">No referral events queued.</p>
            ) : (
              refEvents.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between rounded-lg border border-[#E5E7EB] p-2.5">
                  <div>
                    <span className="font-semibold">{ev.conversion_type}</span> ·{" "}
                    <span className="font-mono">{ev.status}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="outline" disabled={busyId === ev.id} onClick={() => void updateReferralEvent(ev.id, "qualified")}>
                      Qualify
                    </Button>
                    <Button size="sm" variant="outline" disabled={busyId === ev.id} onClick={() => void updateReferralEvent(ev.id, "rejected_fraud")}>
                      Flag Fraud
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </form>

        {/* 3. Partnership Application Review */}
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 text-xs">
          <h3 className="flex items-center gap-2 font-heading text-base font-bold text-[#111111]">
            <Handshake className="h-4 w-4 text-[#C9A227]" />
            Partnership Applications ({partnerships.length})
          </h3>
          <div className="mt-4 max-h-80 space-y-3 overflow-y-auto">
            {partnerships.length === 0 ? (
              <p className="text-[#6B7280]">No partnership applications received yet.</p>
            ) : (
              partnerships.map((app) => (
                <div key={app.id} className="rounded-xl border border-[#E5E7EB] p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#0F172A]">
                      {app.business_name} ({app.country})
                    </span>
                    <span className="rounded bg-[#F5F7FA] px-2 py-0.5 font-mono text-[11px]">
                      {app.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[#6B7280]">
                    {app.partnership_type} · {app.business_email}
                  </p>
                  <p className="mt-1 text-[#374151]">{app.proposal}</p>
                  <div className="mt-2.5 flex gap-1.5">
                    <Button size="sm" variant="outline" disabled={busyId === app.id} onClick={() => void updatePartnership(app.id, "under_review")}>
                      Review
                    </Button>
                    <Button size="sm" variant="primary" disabled={busyId === app.id} onClick={() => void updatePartnership(app.id, "approved")}>
                      Approve
                    </Button>
                    <Button size="sm" variant="outline" disabled={busyId === app.id} onClick={() => void updatePartnership(app.id, "declined")}>
                      Decline
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 4. Growth Experiments & Editorial Marketing + Consented Emails */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 text-xs space-y-4">
          <h3 className="flex items-center gap-2 font-heading text-base font-bold text-[#111111]">
            <FlaskConical className="h-4 w-4 text-[#315CF5]" />
            Growth Experiments ({experiments.length})
          </h3>
          <form onSubmit={createExperiment} className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={expKey}
              onChange={(e) => setExpKey(e.target.value)}
              placeholder="key (e.g. hero_cta_test)"
              className="rounded-lg border border-[#E2E5EB] px-2.5 py-1.5 font-mono"
            />
            <input
              type="text"
              required
              value={expName}
              onChange={(e) => setExpName(e.target.value)}
              placeholder="Experiment name"
              className="rounded-lg border border-[#E2E5EB] px-2.5 py-1.5"
            />
            <input
              type="text"
              value={expRoute}
              onChange={(e) => setExpRoute(e.target.value)}
              placeholder="/explore/fashion-discovery"
              className="rounded-lg border border-[#E2E5EB] px-2.5 py-1.5"
            />
            <input
              type="text"
              value={expChannel}
              onChange={(e) => setExpChannel(e.target.value)}
              placeholder="Channel (organic, social, email)"
              className="rounded-lg border border-[#E2E5EB] px-2.5 py-1.5"
            />
            <div className="col-span-2">
              <Button type="submit" size="sm" variant="primary" disabled={busyId === "new-exp"}>
                {busyId === "new-exp" ? "Starting..." : "Create Experiment"}
              </Button>
            </div>
          </form>

          <div className="space-y-2">
            {experiments.map((exp) => (
              <div key={exp.id} className="rounded-xl border border-[#E5E7EB] p-3">
                <div className="flex items-center justify-between font-semibold">
                  <span>{exp.name} ({exp.experiment_key})</span>
                  <span className="font-mono text-[11px]">{exp.status}</span>
                </div>
                {exp.variantBreakdown && exp.variantBreakdown.length > 0 && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {exp.variantBreakdown.map((vb) => (
                      <div key={vb.key} className="rounded bg-[#F5F7FA] p-2">
                        <span className="font-semibold">{vb.label}:</span> {vb.views} views ·{" "}
                        {vb.conversions} conv ({vb.conversionRatePercent}%)
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <form onSubmit={publishEditorial} className="space-y-3 rounded-2xl border border-[#E2E5EB] bg-white p-6 text-xs">
            <h3 className="flex items-center gap-2 font-heading text-base font-bold text-[#111111]">
              <BookOpen className="h-4 w-4 text-[#C9A227]" />
              Publish Editorial Guide / Collection
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={edType}
                onChange={(e) => setEdType(e.target.value)}
                className="rounded-lg border border-[#E2E5EB] bg-white px-2.5 py-1.5"
              >
                <option value="article">Brand Discovery Article</option>
                <option value="editorial">Product Discovery Guide</option>
                <option value="collection">Category / Country Collection</option>
                <option value="country">Regional Market Feature</option>
              </select>
              <input
                type="text"
                value={edCountry}
                onChange={(e) => setEdCountry(e.target.value)}
                placeholder="Country (e.g. India, GLOBAL)"
                className="rounded-lg border border-[#E2E5EB] px-2.5 py-1.5"
              />
            </div>
            <input
              type="text"
              required
              value={edTitle}
              onChange={(e) => setEdTitle(e.target.value)}
              placeholder="SEO Article Headline"
              className="w-full rounded-lg border border-[#E2E5EB] px-2.5 py-1.5"
            />
            <input
              type="text"
              value={edSubtitle}
              onChange={(e) => setEdSubtitle(e.target.value)}
              placeholder="Meta description / subtitle"
              className="w-full rounded-lg border border-[#E2E5EB] px-2.5 py-1.5"
            />
            <textarea
              rows={3}
              required
              value={edBody}
              onChange={(e) => setEdBody(e.target.value)}
              placeholder="Full editorial article body..."
              className="w-full rounded-lg border border-[#E2E5EB] px-2.5 py-1.5"
            />
            <Button type="submit" size="sm" variant="primary" disabled={busyId === "editorial"}>
              {busyId === "editorial" ? "Publishing..." : "Publish to Guides"}
            </Button>
          </form>

          <div className="rounded-2xl border border-[#E2E5EB] bg-white p-6 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-heading text-base font-bold text-[#111111]">
                <Mail className="h-4 w-4 text-[#315CF5]" />
                Email Marketing &amp; Consent ({templates.length} Templates)
              </h3>
              <Button size="sm" variant="outline" disabled={busyId === "email-queue"} onClick={() => void queueNewsletterCampaign()}>
                Queue Consented Newsletter
              </Button>
            </div>
            {subStats && (
              <p className="text-[#6B7280]">
                Active consented subscribers: <strong>{subStats.activeConsented}</strong> ·
                Unsubscribed: <strong>{subStats.unsubscribed}</strong>
              </p>
            )}
            <div className="space-y-1.5">
              {templates.map((t) => (
                <div key={t.template_key} className="flex items-center justify-between rounded-lg border border-[#E5E7EB] px-3 py-2">
                  <div>
                    <span className="font-mono font-semibold">{t.template_key}</span> — {t.subject}
                  </div>
                  <span className="rounded bg-[#F5F7FA] px-2 py-0.5 text-[11px]">{t.category}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
