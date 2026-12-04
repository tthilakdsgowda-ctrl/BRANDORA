import type { SupabaseClient } from "@supabase/supabase-js";
import { getBrandSubscription } from "@/lib/brand/serverHelpers";

/**
 * Privacy & Statistical Thresholds
 */
export const MIN_SEARCH_THRESHOLD = 3;
export const MIN_BENCHMARK_COHORT_SIZE = 5;

export const METRIC_DEFINITIONS = [
  {
    key: "ctrPercent",
    label: "Click-Through Rate (CTR)",
    formula: "(Outbound Website Clicks / Relevant Profile + Product Views) × 100",
    denominator: "Total deduplicated profile views plus product detail views",
  },
  {
    key: "productEngagementRatePercent",
    label: "Product Engagement Rate",
    formula: "((Product Outbound Clicks + Product Saves) / Product Detail Views) × 100",
    denominator: "Deduplicated product detail views in the selected date window",
  },
  {
    key: "searchEngagementRatePercent",
    label: "Search Engagement Rate",
    formula: "(Search Result Clicks / Total Searches) × 100",
    denominator: "Aggregated searches meeting minimum threshold",
  },
  {
    key: "profileCompletenessScore",
    label: "Public Profile Completeness Score",
    formula: "Weighted completeness across description, website, logo, cover, category & verified public links (0–100)",
    denominator: "Maximum public completeness checklist of 100 points",
  },
] as const;

export interface AnalyticsPlanCapabilities {
  planKey: string;
  displayName: string;
  historicalDaysLimit: number;
  exportEnabled: boolean;
  benchmarkingEnabled: boolean;
  competitorDiscoveryEnabled: boolean;
  maxTrackedProducts: number;
}

export const DEFAULT_PLAN_CAPABILITIES: Record<string, AnalyticsPlanCapabilities> = {
  free: {
    planKey: "free",
    displayName: "Free Analytics",
    historicalDaysLimit: 30,
    exportEnabled: false,
    benchmarkingEnabled: false,
    competitorDiscoveryEnabled: true,
    maxTrackedProducts: 10,
  },
  growth: {
    planKey: "growth",
    displayName: "Growth Analytics",
    historicalDaysLimit: 90,
    exportEnabled: true,
    benchmarkingEnabled: false,
    competitorDiscoveryEnabled: true,
    maxTrackedProducts: 100,
  },
  pro: {
    planKey: "pro",
    displayName: "Pro Analytics",
    historicalDaysLimit: 180,
    exportEnabled: true,
    benchmarkingEnabled: true,
    competitorDiscoveryEnabled: true,
    maxTrackedProducts: 250,
  },
  professional: {
    planKey: "professional",
    displayName: "Professional BI",
    historicalDaysLimit: 365,
    exportEnabled: true,
    benchmarkingEnabled: true,
    competitorDiscoveryEnabled: true,
    maxTrackedProducts: 1000,
  },
  business: {
    planKey: "business",
    displayName: "Business BI",
    historicalDaysLimit: 365,
    exportEnabled: true,
    benchmarkingEnabled: true,
    competitorDiscoveryEnabled: true,
    maxTrackedProducts: 1000,
  },
  enterprise: {
    planKey: "enterprise",
    displayName: "Enterprise Intelligence",
    historicalDaysLimit: 1825,
    exportEnabled: true,
    benchmarkingEnabled: true,
    competitorDiscoveryEnabled: true,
    maxTrackedProducts: 10000,
  },
};

export async function resolveBrandAnalyticsCapabilities(
  supabase: SupabaseClient,
  brandId: string,
  userRole: string
): Promise<AnalyticsPlanCapabilities> {
  if (userRole === "admin") {
    return DEFAULT_PLAN_CAPABILITIES.enterprise;
  }

  const sub = await getBrandSubscription(supabase, brandId);
  const mappedKey = sub.isProActive ? sub.plan : "free";

  const { data: cfg } = await supabase
    .from("analytics_plan_configs")
    .select("*")
    .eq("plan_key", mappedKey)
    .maybeSingle();

  if (cfg) {
    return {
      planKey: cfg.plan_key,
      displayName: cfg.display_name,
      historicalDaysLimit: cfg.historical_days_limit ?? 30,
      exportEnabled: Boolean(cfg.export_enabled),
      benchmarkingEnabled: Boolean(cfg.benchmarking_enabled),
      competitorDiscoveryEnabled: Boolean(cfg.competitor_discovery_enabled),
      maxTrackedProducts: cfg.max_tracked_products ?? 10,
    };
  }

  return DEFAULT_PLAN_CAPABILITIES[mappedKey] ?? DEFAULT_PLAN_CAPABILITIES.free;
}

export function resolveDateWindow(params: {
  range?: string | null;
  from?: string | null;
  to?: string | null;
  maxHistoricalDays?: number;
}): {
  sinceIso: string | null;
  untilIso: string | null;
  label: string;
} {
  const { range = "30d", from, to, maxHistoricalDays } = params;

  if (from) {
    const startMs = new Date(from).getTime();
    const endMs = to ? new Date(to).getTime() : Date.now();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
      const clampedStart =
        maxHistoricalDays && Date.now() - startMs > maxHistoricalDays * 86400 * 1000
          ? new Date(Date.now() - maxHistoricalDays * 86400 * 1000)
          : new Date(startMs);
      return {
        sinceIso: clampedStart.toISOString(),
        untilIso: new Date(endMs).toISOString(),
        label: `${clampedStart.toISOString().slice(0, 10)} to ${new Date(endMs).toISOString().slice(0, 10)}`,
      };
    }
  }

  let requestedDays: number | null =
    range === "7d"
      ? 7
      : range === "90d"
      ? 90
      : range === "12m" || range === "365d"
      ? 365
      : range === "all"
      ? null
      : 30;

  if (maxHistoricalDays && (!requestedDays || requestedDays > maxHistoricalDays)) {
    requestedDays = maxHistoricalDays;
  }

  return {
    sinceIso: requestedDays
      ? new Date(Date.now() - requestedDays * 86400 * 1000).toISOString()
      : null,
    untilIso: null,
    label: requestedDays ? `Last ${requestedDays} days` : "All Time",
  };
}

export function getTimeBucketKey(
  dateStr: string,
  granularity: "daily" | "weekly" | "monthly"
): string {
  const d = new Date(dateStr);
  if (granularity === "monthly") {
    return dateStr.slice(0, 7);
  }
  if (granularity === "weekly") {
    const day = d.getUTCDay();
    const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), diff));
    return monday.toISOString().slice(0, 10);
  }
  return dateStr.slice(0, 10);
}

export function computeCtr(numerator: number, denominator: number): number {
  if (denominator <= 0 || numerator <= 0) return 0;
  return Number(((numerator / denominator) * 100).toFixed(2));
}

export function computePublicProfileCompleteness(brand: {
  tagline?: string | null;
  description?: string | null;
  official_url?: string | null;
  logo_url?: string | null;
  cover_url?: string | null;
  social_links?: Record<string, unknown> | null;
  is_verified?: boolean;
}, productCount = 0): number {
  let score = 15; // base approved presence
  if (brand.tagline && brand.tagline.trim().length >= 5) score += 10;
  if (brand.description && brand.description.trim().length >= 40) score += 20;
  if (brand.official_url) score += 15;
  if (brand.logo_url) score += 10;
  if (brand.cover_url) score += 10;
  const socialCount =
    brand.social_links && typeof brand.social_links === "object"
      ? Object.values(brand.social_links).filter((v) => typeof v === "string" && v.trim()).length
      : 0;
  if (socialCount > 0) score += 10;
  if (productCount > 0) score += 10;
  return Math.min(100, score);
}

export function computeCohortBenchmarks(
  rows: { profileViews: number; productViews: number; outboundClicks: number; productCount: number }[],
  minThreshold = MIN_BENCHMARK_COHORT_SIZE
) {
  if (rows.length < minThreshold) {
    return {
      meetsThreshold: false,
      cohortSize: rows.length,
      minCohortThreshold: minThreshold,
      benchmarks: null,
    };
  }

  const avg = (vals: number[]) =>
    vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;

  const avgProfileViews = avg(rows.map((r) => r.profileViews));
  const avgProductViews = avg(rows.map((r) => r.productViews));
  const avgOutboundClicks = avg(rows.map((r) => r.outboundClicks));
  const avgProductCount = avg(rows.map((r) => r.productCount));
  const totalViews = rows.reduce((a, r) => a + r.profileViews + r.productViews, 0);
  const totalClicks = rows.reduce((a, r) => a + r.outboundClicks, 0);

  return {
    meetsThreshold: true,
    cohortSize: rows.length,
    minCohortThreshold: minThreshold,
    benchmarks: {
      avgProfileViews,
      avgProductViews,
      avgOutboundClicks,
      avgProductCount,
      cohortCtrPercent: computeCtr(totalClicks, totalViews),
    },
  };
}

/**
 * Pure TypeScript minimal valid PDF generator (PDF-1.4) for business intelligence reports.
 * Renders Brand Name, Report Period, Metric Definitions, Summary KPIs & Table lines safely.
 */
export function buildSimplePdfReport(params: {
  title: string;
  brandName: string;
  periodLabel: string;
  generatedAt: string;
  lines: string[];
}): Buffer {
  const escapePdf = (s: string) =>
    s
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)");

  const allLines = [
    params.title,
    `Brand: ${params.brandName} | Period: ${params.periodLabel}`,
    `Generated: ${params.generatedAt}`,
    "------------------------------------------------------------------------",
    ...params.lines.slice(0, 46),
  ];

  const streamOps = [
    "BT",
    "/F1 10 Tf",
    "48 760 Td",
    "14 TL",
    ...allLines.map((line, idx) =>
      idx === 0 ? `(${escapePdf(line)}) Tj` : `T* (${escapePdf(line)}) Tj`
    ),
    "ET",
  ].join("\n");

  const objects: string[] = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    `4 0 obj << /Length ${Buffer.byteLength(streamOps, "utf8")} >> stream\n${streamOps}\nendstream endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
  ];

  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, "utf8"));
    body += `${obj}\n`;
  }

  const xrefStart = Buffer.byteLength(body, "utf8");
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    body += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(body, "utf8");
}
