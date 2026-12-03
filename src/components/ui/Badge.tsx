import React from "react";
import { CheckCircle2, Sparkles, Tag } from "lucide-react";

export function SponsoredBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-[#111111] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-white ${className}`}
      aria-label="Sponsored paid placement"
    >
      SPONSORED
    </span>
  );
}

export function SampleVerifiedBadge({ label = "Sample Profile" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#315CF5]/25 bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#315CF5]">
      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  );
}

export function GoldBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#C9A45C]/45 bg-[#FAF6EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#9E7935]">
      <Sparkles className="h-3 w-3" aria-hidden="true" />
      {children}
    </span>
  );
}

export function DealBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
      <Tag className="h-3 w-3" aria-hidden="true" />
      {children}
    </span>
  );
}
