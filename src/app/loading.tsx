import React from "react";

export default function Loading() {
  return (
    <div className="mx-auto flex min-h-[55vh] max-w-[1280px] flex-col items-center justify-center gap-5 px-5">
      <div className="flex h-20 w-20 animate-pulse items-center justify-center rounded-2xl border border-[#315CF5]/20 bg-[#EEF2FF]">
        <img
          src="/logos/brandora-monogram.svg"
          alt="Loading BRANDORA"
          className="h-12 w-12"
        />
      </div>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
        Discover · Compare · Connect · Shop
      </p>
    </div>
  );
}
