import type { Metadata } from "next";
import { buildSeoMetadata } from "@/lib/seo/config";

export const metadata: Metadata = buildSeoMetadata({
  title: "Brand Intelligence & Competitor Analytics | BRANDORA",
  description:
    "Analyze profile views, product popularity, country distribution, category demand, search trends, competitor discovery, and anonymized cohort benchmarks.",
  canonicalPath: "/dashboard/intelligence",
});

export default function BrandIntelligenceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
