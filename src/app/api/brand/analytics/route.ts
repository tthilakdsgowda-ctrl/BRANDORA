import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { getBrandSubscription } from "@/lib/brand/serverHelpers";
import {
  computeCtr,
  getTimeBucketKey,
  METRIC_DEFINITIONS,
  resolveBrandAnalyticsCapabilities,
  resolveDateWindow,
} from "@/lib/intelligence/engine";

/**
 * Brand Owner Analytics & Business Intelligence Endpoint.
 * Strictly validates brand ownership, preserves legacy `metrics` & Pro CSV gates,
 * and returns extended country, category, top products, unique sessions & trend breakdowns.
 */
export async function GET(request: Request) {
  const { errorResponse, session } = await requireRole([
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get("brandId");
  const range = searchParams.get("range") ?? "30d";
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const granularityParam = searchParams.get("granularity");
  const granularity: "daily" | "weekly" | "monthly" =
    granularityParam === "weekly" || granularityParam === "monthly"
      ? granularityParam
      : "daily";
  const format = searchParams.get("format") ?? "json";

  if (!brandId) {
    return NextResponse.json(
      { error: "brandId query parameter is required." },
      { status: 400 }
    );
  }

  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id, name, slug, country")
    .eq("id", brandId)
    .single();

  if (
    !brand ||
    (brand.owner_id !== session.userId && session.role !== "admin")
  ) {
    return NextResponse.json(
      { error: "Forbidden: cannot view analytics for another brand." },
      { status: 403 }
    );
  }

  const [sub, planCapabilities] = await Promise.all([
    getBrandSubscription(supabase, brandId),
    resolveBrandAnalyticsCapabilities(supabase, brandId, session.role),
  ]);

  const { sinceIso, untilIso, label: periodLabel } = resolveDateWindow({
    range,
    from,
    to,
    maxHistoricalDays:
      session.role === "admin" ? undefined : planCapabilities.historicalDaysLimit,
  });

  if (format === "csv" && !planCapabilities.exportEnabled && !sub.isProActive && session.role !== "admin") {
    return NextResponse.json(
      { error: "Performance CSV export requires an eligible paid analytics plan." },
      { status: 403 }
    );
  }

  let eventsQuery = supabase
    .from("discovery_events")
    .select("event_type, product_id, session_fingerprint, metadata, created_at")
    .eq("brand_id", brandId);
  if (sinceIso) eventsQuery = eventsQuery.gte("created_at", sinceIso);
  if (untilIso) eventsQuery = eventsQuery.lte("created_at", untilIso);

  let rollupsQ = supabase
    .from("daily_brand_metrics")
    .select("*")
    .eq("brand_id", brandId)
    .order("metric_date", { ascending: true });
  if (sinceIso) rollupsQ = rollupsQ.gte("metric_date", sinceIso.slice(0, 10));
  if (untilIso) rollupsQ = rollupsQ.lte("metric_date", untilIso.slice(0, 10));

  let countryQ = supabase
    .from("country_metrics")
    .select("country_code, profile_views, product_views, outbound_clicks")
    .eq("brand_id", brandId);
  if (sinceIso) countryQ = countryQ.gte("metric_date", sinceIso.slice(0, 10));
  if (untilIso) countryQ = countryQ.lte("metric_date", untilIso.slice(0, 10));

  const favQuery = supabase
    .from("favourites")
    .select("id", { count: "exact", head: true })
    .eq("brand_id", brandId);

  let adClicksQuery = supabase
    .from("clicks")
    .select("id", { count: "exact", head: true })
    .eq("brand_id", brandId)
    .eq("target_type", "advertisement");
  if (sinceIso) adClicksQuery = adClicksQuery.gte("created_at", sinceIso);

  const [
    eventsRes,
    rollupsRes,
    countryRes,
    favRes,
    adClicksRes,
    campRes,
    productsRes,
    brandCatsRes,
  ] = await Promise.all([
    eventsQuery,
    rollupsQ,
    countryQ,
    favQuery,
    adClicksQuery,
    supabase.from("campaigns").select("id").eq("brand_id", brandId),
    supabase
      .from("products")
      .select("id, title, slug, category_id, categories(name)")
      .eq("brand_id", brandId),
    supabase
      .from("brand_categories")
      .select("category_id, categories(name)")
      .eq("brand_id", brandId),
  ]);

  const campaignIds = (campRes.data ?? []).map((c) => c.id);
  let adImpressionsCount = 0;
  if (campaignIds.length > 0) {
    let impQ = supabase
      .from("impressions")
      .select("id", { count: "exact", head: true })
      .in("campaign_id", campaignIds);
    if (sinceIso) impQ = impQ.gte("created_at", sinceIso);
    const impRes = await impQ;
    adImpressionsCount = impRes.count ?? 0;
  }

  const events = eventsRes.data ?? [];
  const rollups = rollupsRes.data ?? [];
  const productRows = productsRes.data ?? [];
  const productIds = productRows.map((p) => p.id);

  // Count product saves directly from favourites if product rows exist
  let productSavesCount = 0;
  if (productIds.length > 0) {
    const { count } = await supabase
      .from("favourites")
      .select("id", { count: "exact", head: true })
      .in("product_id", productIds);
    productSavesCount = count ?? 0;
  }

  // Reconcile totals from rollups when present, otherwise source events directly
  const rollupProfileViews = rollups.reduce((a, r) => a + (r.profile_views ?? 0), 0);
  const rollupProductViews = rollups.reduce((a, r) => a + (r.product_views ?? 0), 0);
  const rollupOutboundClicks = rollups.reduce((a, r) => a + (r.outbound_clicks ?? 0), 0);
  const rollupFollows = rollups.reduce((a, r) => a + (r.follows ?? 0), 0);

  const rawProfileViews = events.filter((e) => e.event_type === "brand_view").length;
  const rawProductViews = events.filter((e) => e.event_type === "product_view").length;
  const rawOutboundClicks = events.filter((e) => e.event_type === "official_website_click").length;

  const brandProfileViews = Math.max(rollupProfileViews, rawProfileViews);
  const productViews = Math.max(rollupProductViews, rawProductViews);
  const officialWebsiteClicks = Math.max(rollupOutboundClicks, rawOutboundClicks);
  const brandFollows = Math.max(rollupFollows, favRes.count ?? 0);

  const uniqueSessions = new Set(
    events.map((e) => e.session_fingerprint).filter(Boolean)
  ).size;
  const ctrPercent = computeCtr(
    officialWebsiteClicks,
    brandProfileViews + productViews
  );

  // Daily/Weekly/Monthly Trend aggregation
  const trendMap = new Map<string, { date: string; views: number; clicks: number; saves: number }>();
  if (sub.isProActive || planCapabilities.exportEnabled || session.role === "admin") {
    for (const r of rollups) {
      const bucket = getTimeBucketKey(r.metric_date, granularity);
      const cur = trendMap.get(bucket) ?? { date: bucket, views: 0, clicks: 0, saves: 0 };
      cur.views += (r.profile_views ?? 0) + (r.product_views ?? 0);
      cur.clicks += r.outbound_clicks ?? 0;
      cur.saves += r.saves ?? 0;
      trendMap.set(bucket, cur);
    }
    if (trendMap.size === 0) {
      for (const ev of events) {
        const bucket = getTimeBucketKey(ev.created_at, granularity);
        const cur = trendMap.get(bucket) ?? { date: bucket, views: 0, clicks: 0, saves: 0 };
        if (ev.event_type === "brand_view" || ev.event_type === "product_view") cur.views += 1;
        if (ev.event_type === "official_website_click") cur.clicks += 1;
        if (ev.event_type === "favourite_action") cur.saves += 1;
        trendMap.set(bucket, cur);
      }
    }
  }
  const dailySeries = Array.from(trendMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  // Country Distribution
  const countryAgg = new Map<string, { country: string; profileViews: number; productViews: number; outboundClicks: number }>();
  for (const cm of countryRes.data ?? []) {
    const code = cm.country_code || "GLOBAL";
    const row = countryAgg.get(code) ?? { country: code, profileViews: 0, productViews: 0, outboundClicks: 0 };
    row.profileViews += cm.profile_views ?? 0;
    row.productViews += cm.product_views ?? 0;
    row.outboundClicks += cm.outbound_clicks ?? 0;
    countryAgg.set(code, row);
  }
  if (countryAgg.size === 0) {
    for (const ev of events) {
      const meta = ev.metadata as { countryCode?: string } | null;
      const code = meta?.countryCode || "GLOBAL";
      const row = countryAgg.get(code) ?? { country: code, profileViews: 0, productViews: 0, outboundClicks: 0 };
      if (ev.event_type === "brand_view") row.profileViews += 1;
      if (ev.event_type === "product_view") row.productViews += 1;
      if (ev.event_type === "official_website_click") row.outboundClicks += 1;
      countryAgg.set(code, row);
    }
  }
  const countryDistribution = Array.from(countryAgg.values()).sort(
    (a, b) =>
      b.profileViews + b.productViews + b.outboundClicks - (a.profileViews + a.productViews + a.outboundClicks)
  );

  // Top-Performing Products + Category Distribution
  const prodStats = new Map<string, { views: number; clicks: number }>();
  for (const ev of events) {
    if (!ev.product_id) continue;
    const cur = prodStats.get(ev.product_id) ?? { views: 0, clicks: 0 };
    if (ev.event_type === "product_view") cur.views += 1;
    if (ev.event_type === "official_website_click") cur.clicks += 1;
    prodStats.set(ev.product_id, cur);
  }

  const categoryAgg = new Map<string, { category: string; productCount: number; views: number; clicks: number }>();
  for (const bc of brandCatsRes.data ?? []) {
    const catName = (bc.categories as unknown as { name?: string } | null)?.name ?? "General";
    if (!categoryAgg.has(catName)) {
      categoryAgg.set(catName, { category: catName, productCount: 0, views: 0, clicks: 0 });
    }
  }

  const topProducts = productRows
    .map((p) => {
      const s = prodStats.get(p.id) ?? { views: 0, clicks: 0 };
      const catName = (p.categories as unknown as { name?: string } | null)?.name ?? "General";
      const cRow = categoryAgg.get(catName) ?? { category: catName, productCount: 0, views: 0, clicks: 0 };
      cRow.productCount += 1;
      cRow.views += s.views;
      cRow.clicks += s.clicks;
      categoryAgg.set(catName, cRow);

      return {
        id: p.id,
        title: p.title,
        slug: p.slug,
        category: catName,
        views: s.views,
        outboundClicks: s.clicks,
        ctrPercent: computeCtr(s.clicks, s.views),
      };
    })
    .sort((a, b) => b.views + b.outboundClicks - (a.views + a.outboundClicks))
    .slice(0, 10);

  const categoryDistribution = Array.from(categoryAgg.values());

  if (format === "csv") {
    const header = `Brand,${brand.name}\nPeriod,${periodLabel}\nGenerated At,${new Date().toISOString()}\nmetric,value\n`;
    const rows = [
      `brand_profile_views,${brandProfileViews}`,
      `product_views,${productViews}`,
      `unique_sessions,${uniqueSessions}`,
      `official_website_clicks,${officialWebsiteClicks}`,
      `ctr_percent,${ctrPercent}`,
      `brand_follows,${brandFollows}`,
      `product_saves,${productSavesCount}`,
      `ad_impressions,${adImpressionsCount}`,
      `ad_clicks,${adClicksRes.count ?? 0}`,
    ].join("\n");

    return new NextResponse(header + rows, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="brandora-${brand.slug || brandId}-analytics.csv"`,
      },
    });
  }

  return NextResponse.json({
    range,
    periodLabel,
    granularity,
    brand: { id: brand.id, name: brand.name, country: brand.country },
    subscriptionPlan: sub.plan,
    isProActive: sub.isProActive,
    planCapabilities,
    metrics: {
      brandProfileViews,
      productViews,
      uniqueSessions,
      officialWebsiteClicks,
      ctrPercent,
      favouriteCount: favRes.count ?? 0,
      brandFollows,
      productSaves: productSavesCount,
      adImpressions: adImpressionsCount,
      adClicks: adClicksRes.count ?? 0,
    },
    dailySeries,
    topProducts,
    countryDistribution,
    categoryDistribution,
    metricDefinitions: METRIC_DEFINITIONS,
  });
}
