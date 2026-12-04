import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin/rbac";

/**
 * Admin SEO & Search Analytics Telemetry.
 * Aggregates real organic landing views, top search queries, and outbound conversions
 * from PostgreSQL discovery_events & clicks. Never fabricates Google Search Console metrics.
 */
export async function GET(request: Request) {
  const { errorResponse, supabase } = await requireAdminPermission("dashboard.read");
  if (errorResponse || !supabase) return errorResponse!;

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "30d";
  const days =
    range === "7d" ? 7 : range === "90d" ? 90 : range === "all" ? null : 30;
  const sinceIso = days
    ? new Date(Date.now() - days * 86400 * 1000).toISOString()
    : null;

  let eventsQ = supabase
    .from("discovery_events")
    .select("event_type, search_query, brand_id, product_id, created_at")
    .order("created_at", { ascending: false })
    .limit(5000);
  if (sinceIso) eventsQ = eventsQ.gte("created_at", sinceIso);

  const { data: events, error } = await eventsQ;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const queryCounts = new Map<string, number>();
  const landingCounts = new Map<string, { type: "brand" | "product"; id: string; views: number }>();
  let outboundConversions = 0;

  for (const ev of events ?? []) {
    if (ev.event_type === "search_query" && ev.search_query) {
      const q = ev.search_query.trim().toLowerCase();
      if (q) queryCounts.set(q, (queryCounts.get(q) ?? 0) + 1);
    } else if (ev.event_type === "brand_view" && ev.brand_id) {
      const k = `brand:${ev.brand_id}`;
      const cur = landingCounts.get(k) ?? { type: "brand", id: ev.brand_id, views: 0 };
      cur.views += 1;
      landingCounts.set(k, cur);
    } else if (ev.event_type === "product_view" && ev.product_id) {
      const k = `product:${ev.product_id}`;
      const cur = landingCounts.get(k) ?? { type: "product", id: ev.product_id, views: 0 };
      cur.views += 1;
      landingCounts.set(k, cur);
    } else if (ev.event_type === "official_website_click") {
      outboundConversions += 1;
    }
  }

  const topSearchQueries = Array.from(queryCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([query, count]) => ({ query, count }));

  const topLandingPages = Array.from(landingCounts.values())
    .sort((a, b) => b.views - a.views)
    .slice(0, 20);

  return NextResponse.json({
    range,
    googleIntegration: {
      siteVerificationConfigured: Boolean(
        process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim()
      ),
      analyticsConfigured: Boolean(
        process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim()
      ),
      searchConsolePropertyConfigured: Boolean(
        process.env.GSC_PROPERTY_URL?.trim()
      ),
      note: "Verify domain ownership in Google Search Console and submit /sitemap.xml to inspect external search impressions.",
    },
    organicSummary: {
      topSearchQueries,
      topLandingPages,
      outboundStoreConversions: outboundConversions,
    },
  });
}
