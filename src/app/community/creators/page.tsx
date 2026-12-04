"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, CheckCircle2, AlertTriangle, BarChart3, Handshake } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";

export default function BrandoraCreatorsPage() {
  const { user } = useAuth();
  const [creators, setCreators] = useState<Array<Record<string, unknown>>>([]);
  const [myApp, setMyApp] = useState<Record<string, unknown> | null>(null);
  const [analytics, setAnalytics] = useState<Record<string, number> | null>(null);
  const [affiliateCount, setAffiliateCount] = useState(0);

  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [niche, setNiche] = useState("Fashion & Design");
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [pitch, setPitch] = useState("");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadCreators = useCallback(async () => {
    const res = await fetch("/api/community/creators", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setCreators(d.creators ?? []);
      setMyApp(d.myApplication ?? null);
      setAnalytics(d.myAnalytics ?? null);
      setAffiliateCount(d.affiliateLinksCount ?? 0);
    }
  }, []);

  useEffect(() => {
    void loadCreators();
  }, [loadCreators]);

  async function applyCreator(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/community/creators", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName, handle, niche, portfolioUrl, pitch }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: d.error ?? "Unable to submit application." });
      return;
    }
    setMsg({ type: "ok", text: "Creator application submitted for administrator review." });
    await loadCreators();
  }

  return (
    <div className="bg-[#FFFFFF]">
      <section className="border-b border-[#E5E7EB] bg-[#0F172A] py-14 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-[#C9A227]">
            <Sparkles className="h-3.5 w-3.5" />
            BRANDORA CREATORS
          </span>
          <h1 className="mt-4 font-heading text-3xl font-bold sm:text-4xl">
            Curate Collections, Share Verified Brands &amp; Collaborate Transparently
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#CBD5E1]">
            Publish brand guides and collections with clear sponsorship and affiliate disclosures.
            Commission eligibility depends strictly on approved affiliate integrations ({affiliateCount}{" "}
            currently active); no guaranteed earnings are implied without verified transactions.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-10 px-4 py-12 sm:px-6 lg:px-8">
        {user && analytics && (
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-6">
            <h2 className="flex items-center gap-2 font-heading text-base font-bold text-[#0F172A]">
              <BarChart3 className="h-4 w-4 text-[#315CF5]" />
              Your Real Engagement Analytics
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-6 text-xs">
              {Object.entries(analytics).map(([k, v]) => (
                <div key={k} className="rounded-xl border border-[#E5E7EB] bg-white p-3">
                  <p className="capitalize text-[#6B7280]">{k.replace(/([A-Z])/g, " $1")}</p>
                  <p className="mt-1 font-heading text-xl font-bold text-[#0F172A]">{v}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 lg:col-span-6 text-xs space-y-4">
            <h2 className="font-heading text-lg font-bold text-[#0F172A]">
              Apply to Join BRANDORA Creators
            </h2>
            {msg && (
              <div className={`flex items-center gap-2 rounded-lg p-3 ${msg.type === "err" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>
                {msg.type === "err" ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                <span>{msg.text}</span>
              </div>
            )}
            {myApp ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-4">
                <p className="font-semibold">Latest Application Status: <span className="font-mono uppercase">{String(myApp.status)}</span></p>
                <p className="mt-1 text-[#6B7280]">Handle: @{String(myApp.handle)} · {String(myApp.niche)}</p>
              </div>
            ) : (
              <form onSubmit={applyCreator} className="space-y-3">
                <input required value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Creator Display Name *" className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2" />
                <input required value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="Handle (lowercase alphanumeric/_) *" className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2" />
                <input value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="Primary Category Niche" className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2" />
                <input required type="url" value={portfolioUrl} onChange={(e) => setPortfolioUrl(e.target.value)} placeholder="HTTPS Portfolio / Editorial Link *" className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2" />
                <textarea required rows={3} minLength={20} value={pitch} onChange={(e) => setPitch(e.target.value)} placeholder="Describe the brand discoveries & curated collections you plan to publish (20+ chars) *" className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2" />
                <Button type="submit" size="sm" variant="primary">Submit Creator Application</Button>
              </form>
            )}

            <div className="border-t border-[#E5E7EB] pt-4 flex items-center justify-between">
              <span className="text-[#6B7280]">Representing a brand looking for creator collaborations?</span>
              <Link href="/partnerships" className="inline-flex items-center gap-1 font-semibold text-[#315CF5] underline">
                <Handshake className="h-3.5 w-3.5" /> Partnership Enquiry
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 lg:col-span-6 space-y-3 text-xs">
            <h2 className="font-heading text-lg font-bold text-[#0F172A]">Active Creators ({creators.length})</h2>
            {creators.length === 0 ? (
              <p className="text-[#6B7280]">No creators approved yet. Submit an application to join our first cohort.</p>
            ) : (
              creators.map((c) => (
                <Link key={String(c.user_id)} href={`/community/${c.username}`} className="flex items-center justify-between rounded-xl border border-[#E5E7EB] p-3 hover:border-[#315CF5]">
                  <div>
                    <p className="font-semibold text-[#0F172A]">{String(c.display_name)} (@{String(c.username)})</p>
                    <p className="text-[#6B7280]">{String(c.country || "Global")} · {String(c.posts_count)} posts</p>
                  </div>
                  <span className="font-semibold text-[#315CF5]">{String(c.followers_count)} followers</span>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
