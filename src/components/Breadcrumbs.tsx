import React from "react";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/structuredData";

export interface BreadcrumbItem {
  name: string;
  path: string;
}

/**
 * Accessible visual Breadcrumb bar paired with Schema.org BreadcrumbList JSON-LD.
 */
export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <>
      <JsonLd data={buildBreadcrumbSchema(items)} />
      <nav
        aria-label="Breadcrumb"
        className="mb-5 flex flex-wrap items-center gap-2 text-[13px] text-[#6B7280]"
      >
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <React.Fragment key={item.path}>
              {idx > 0 && <span aria-hidden="true">/</span>}
              {isLast ? (
                <span className="font-medium text-[#111111]" aria-current="page">
                  {item.name}
                </span>
              ) : (
                <Link
                  href={item.path}
                  className="text-[#315CF5] hover:underline focus-ring rounded"
                >
                  {item.name}
                </Link>
              )}
            </React.Fragment>
          );
        })}
      </nav>
    </>
  );
}
