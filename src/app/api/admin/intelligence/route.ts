import { NextResponse } from "next/server";
import {
  checkAdminRateLimit,
  requireAdminPermission,
  writeAdminAuditLog,
} from "@/lib/admin/rbac";
import {
  computeCohortBenchmarks,
  MIN_BENCHMARK_COHORT_SIZE,
  resolveDateWindow,
} from "@/lib/intelligence/engine";

/**
 * Platform Admin Intelligence Dashboard API (`GET / PATCH /api/admin/intelligence`).
 */
export async function GET(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "dashboard.read"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "30d";
  const { sinceIso, label } = resolveDateWindow({ range });
  const sinceDate = sinceIso ? sinceIso.slice(0, 10) : null;

  let brandMetricsQ = supabase
    .from("daily_brand_metrics")
    .select("metric_date, profile_views, product_views, outbound_clicks, saves, follows")
    .order("metric_date", { ascending: true });
  if (sinceDate) brandMetricsQ = brandMetricsQ.gte("metric_date", sinceDate);

  let countryQ = supabase
    .from("country_metrics")
    .select("country_code, profile_views, product_views, outbound_clicks")
    .is("brand_id", null);
  if (sinceDate) countryQ = countryQ.gte("metric_date", sinceDate);

  let catQ = supabase
    .from("category_metrics")
    .select("category_id, views, searches, engagement_count, categories(name, slug)");
  if (sinceDate) catQ = catQ.gte("metric_date", sinceDate);

  let searchQ = supabase
    .from("search_trends_aggregated")
    .select("normalized_search_term, search_count, result_count, engagement_count")
    .order("search_count", { ascending: false })
    .limit(30);
  if (sinceDate) searchQ = searchQ.gte("metric_date", sinceDate);

  const [
    brandsCountRes,
    productsCountRes,
    brandMetricsRes,
    countryRes,
    catRes,
    searchRes,
    brandsGrowthRes,
    dupEventsRes,
    plansRes,
    cohortsRes,
  ] = await Promise.all([
    supabase.from("brands").select("id", { count: "exact", head: true }),
    supabase.from("products").select("id", { count: "exact", head: true }),
    brandMetricsQ,
    countryQ,
    catQ,
    searchQ,
    supabase
      .from("brands")
      .select("created_at")
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("analytics_events")
      .select("id", { count: "exact", head: true })
      .eq("is_duplicate", true),
    supabase
      .from("analytics_plan_configs")
      .select("*")
      .order("historical_days_limit", { ascending: true }),
    supabase
      .from("benchmark_cohorts")
      .select("*")
      .order("computed_at", { ascending: false })
      .limit(20),
  ]);

  const rollups = brandMetricsRes.data ?? [];
  const totalProfileViews = rollups.reduce((a, r) => a + (r.profile_views ?? 0), 0);
  const totalProductViews = rollups.reduce((a, r) => a + (r.product_views ?? 0), 0);
  const totalOutboundClicks = rollups.reduce((a, r) => a + (r.outbound_clicks ?? 0), 0);

  const dailyEngagementMap = new Map<string, { date: string; views: number; clicks: number }>();
  for (const r of rollups) {
    const cur = dailyEngagementMap.get(r.metric_date) ?? {
      date: r.metric_date,
      views: 0,
      clicks: 0,
    };
    cur.views += (r.profile_views ?? 0) + (r.product_views ?? 0);
    cur.clicks += r.outbound_clicks ?? 0;
    dailyEngagementMap.set(r.metric_date, cur);
  }

  const brandGrowthMap = new Map<string, number>();
  for (const b of brandsGrowthRes.data ?? []) {
    const month = String(b.created_at).slice(0, 7);
    brandGrowthMap.set(month, (brandGrowthMap.get(month) ?? 0) + 1);
  }

  const countryAgg = new Map<string, { country: string; views: number; clicks: number }>();
  for (const c of countryRes.data ?? []) {
    const code = c.country_code || "GLOBAL";
    const cur = countryAgg.get(code) ?? { country: code, views: 0, clicks: 0 };
    cur.views += (c.profile_views ?? 0) + (c.product_views ?? 0);
    cur.clicks += c.outbound_clicks ?? 0;
    countryAgg.set(code, cur);
  }

  const catAgg = new Map<string, { name: string; views: number; searches: number; engagement: number }>();
  for (const c of catRes.data ?? []) {
    const rel = c.categories as unknown as { name?: string } | null;
    const name = rel?.name ?? c.category_id;
    const cur = catAgg.get(name) ?? { name, views: 0, searches: 0, engagement: 0 };
    cur.views += c.views ?? 0;
    cur.searches += c.searches ?? 0;
    cur.engagement += c.engagement_count ?? 0;
    catAgg.set(name, cur);
  }

  return NextResponse.json({
    periodLabel: label,
    kpis: {
      totalBrands: brandsCountRes.count ?? 0,
      totalProducts: productsCountRes.count ?? 0,
      totalProfileViews,
      totalProductViews,
      totalOutboundClicks,
      duplicateEventsFiltered: dupEventsRes.count ?? 0,
    },
    popularCategories: Array.from(catAgg.values())
      .sort((a, b) => b.views + b.engagement - (a.views + a.engagement))
      .slice(0, 12),
    activeCountries: Array.from(countryAgg.values())
      .sort((a, b) => b.views + b.clicks - (a.views + a.clicks))
      .slice(0, 15),
    searchTrends: searchRes.data ?? [],
    engagementTrends: Array.from(dailyEngagementMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
    brandGrowthTrends: Array.from(brandGrowthMap.entries())
      .map(([month, count]) => ({ month, newBrands: count }))
      .sort((a, b) => a.month.localeCompare(b.month)),
    planConfigs: plansRes.data ?? [],
    benchmarkCohorts: cohortsRes.data ?? [],
    systemHealth: {
      rollupTablesReady: !brandMetricsRes.error,
      duplicateFilterActive: true,
      minCohortThreshold: MIN_BENCHMARK_COHORT_SIZE,
    },
  });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "plans.manage"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  if (!checkAdminRateLimit(session.userId, "admin_intelligence", 60).allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (body.action === "recompute_cohorts") {
    const sinceDate = new Date(Date.now() - 30 * 86400 * 1000).toISOString().slice(0, 10);
    const [{ data: brands }, { data: rollups }] = await Promise.all([
      supabase
        .from("brands")
        .select("id, products(id, listing_status)")
        .eq("approval_status", "approved")
        .limit(500),
      supabase
        .from("daily_brand_metrics")
        .select("brand_id, profile_views, product_views, outbound_clicks")
        .gte("metric_date", sinceDate),
    ]);

    const rMap = new Map<string, { profileViews: number; productViews: number; outboundClicks: number }>();
    for (const r of rollups ?? []) {
      const cur = rMap.get(r.brand_id) ?? { profileViews: 0, productViews: 0, outboundClicks: 0 };
      cur.profileViews += r.profile_views ?? 0;
      cur.productViews += r.product_views ?? 0;
      cur.outboundClicks += r.outbound_clicks ?? 0;
      rMap.set(r.brand_id, cur);
    }

    const input = (brands ?? []).map((b) => ({
      ...(rMap.get(b.id) ?? { profileViews: 0, productViews: 0, outboundClicks: 0 }),
      productCount: (Array.isArray(b.products) ? b.products : []).filter(
        (p: { listing_status?: string }) => p.listing_status === "published"
      ).length,
    }));

    const cohort = computeCohortBenchmarks(input, MIN_BENCHMARK_COHORT_SIZE);
    const { data: saved, error } = await supabase
      .from("benchmark_cohorts")
      .upsert(
        {
          category_slug: "all",
          country_code: "GLOBAL",
          metric_period: "30d",
          cohort_size: cohort.cohortSize,
          min_cohort_threshold: MIN_BENCHMARK_COHORT_SIZE,
          aggregated_metrics: cohort.benchmarks ?? {},
          computed_at: new Date().toISOString(),
        },
        { onConflict: "category_slug,country_code,metric_period" }
      )
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: "intelligence.cohorts_recomputed",
      entityType: "benchmark_cohorts",
      entityId: saved?.id,
      newValue: { cohortSize: cohort.cohortSize, meetsThreshold: cohort.meetsThreshold },
    });

    return NextResponse.json({ cohort: saved, meetsThreshold: cohort.meetsThreshold });
  }

  if (body.action === "update_plan" && typeof body.planKey === "string") {
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (typeof body.historicalDaysLimit === "number" && body.historicalDaysLimit >= 7) {
      updates.historical_days_limit = Math.round(body.historicalDaysLimit);
    }
    if (typeof body.exportEnabled === "boolean") updates.export_enabled = body.exportEnabled;
    if (typeof body.benchmarkingEnabled === "boolean") {
      updates.benchmarking_enabled = body.benchmarkingEnabled;
    }
    if (typeof body.competitorDiscoveryEnabled === "boolean") {
      updates.competitor_discovery_enabled = body.competitorDiscoveryEnabled;
    }
    if (typeof body.maxTrackedProducts === "number" && body.maxTrackedProducts >= 1) {
      updates.max_tracked_products = Math.round(body.maxTrackedProducts);
    }

    const { data, error } = await supabase
      .from("analytics_plan_configs")
      .update(updates)
      .eq("plan_key", body.planKey)
      .select()
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message ?? "Plan update failed." }, { status: 400 });
    }

    await writeAdminAuditLog({
      actorId: session.userId,
      action: "intelligence.plan_updated",
      entityType: "analytics_plan_configs",
      newValue: { planKey: body.planKey, ...updates },
    });

    return NextResponse.json({ plan: data });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
