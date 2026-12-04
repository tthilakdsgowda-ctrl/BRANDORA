import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { CategoryInfo } from "@/types/brandora";

export function CategoryCard({
  category,
  active = false,
  href,
}: {
  category: CategoryInfo;
  active?: boolean;
  href?: string;
}) {
  return (
    <Link
      href={href ?? `/categories/${encodeURIComponent(category.id.toLowerCase())}`}
      className={`group flex flex-col justify-between rounded-2xl border p-5 transition-all hover:-translate-y-0.5 hover:shadow-card focus-ring ${
        active
          ? "border-2 border-[#315CF5] bg-[#EEF2FF]"
          : "border-[#E2E5EB] bg-white hover:border-[#CBD0D9]"
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-heading text-base font-bold text-[#111111]">
          {category.name}
        </h3>
        <span className="text-xs font-semibold text-[#315CF5]">
          {category.sampleCount}
        </span>
      </div>
      <p className="mb-3 text-[12.5px] leading-relaxed text-[#6B7280]">
        {category.description}
      </p>
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#111111] group-hover:text-[#315CF5]">
        Explore {category.name}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    </Link>
  );
}
