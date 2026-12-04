import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { buildSeoMetadata } from "@/lib/seo/config";
import { getEditorialGuides } from "@/lib/seo/data";

export const metadata: Metadata = buildSeoMetadata({
  title: "Brand Discovery Guides, Stories & Buying Insights | BRANDORA",
  description:
    "Read editorial articles, brand discovery stories, and category buying guides published on BRANDORA.",
  canonicalPath: "/guides",
});

export default async function GuidesIndexPage() {
  const guides = await getEditorialGuides();

  return (
    <div className="mx-auto max-w-[1280px] space-y-10 px-5 py-10 sm:px-7">
      <Breadcrumbs
        items={[
          { name: "Home", path: "/" },
          { name: "Guides", path: "/guides" },
        ]}
      />

      <header>
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#315CF5]">
          Editorial &amp; Category Guides
        </p>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
          BRANDORA Discovery Guides
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#6B7280]">
          Independent guides, category playbooks, and international brand stories structured with Schema.org Article markup.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {guides.map((g) => (
          <Link
            key={g.slug}
            href={`/guides/${g.slug}`}
            className="flex flex-col justify-between rounded-2xl border border-[#E2E5EB] bg-white p-6 transition-all hover:border-[#315CF5] hover:shadow-card"
          >
            <div>
              <span className="inline-block rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#315CF5]">
                {g.categoryLabel}
              </span>
              <h2 className="mt-3 font-heading text-lg font-bold leading-snug text-[#111111]">
                {g.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#6B7280]">
                {g.summary}
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-[#ECEEF2] pt-3 text-xs text-[#6B7280]">
              <span>Updated {g.updatedAt}</span>
              <span className="font-semibold text-[#315CF5]">Read Guide →</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
