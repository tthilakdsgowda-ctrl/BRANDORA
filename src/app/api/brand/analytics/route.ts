import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { getBrandSubscription } from "@/lib/brand/serverHelpers";

/**
 * Returns real PostgreSQL analytics events for the owning brand (no fabricated numbers).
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
  const format = searchParams.get("format") ?? "json";

  if (!brandId) {
    return NextResponse.json(
      { error: "brandId query parameter is required." },
      { status: 400 }
    );
  }

  // Verify ownership
  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id, name")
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

  const sub = await getBrandSubscription(supabase, brandId);

  const days =
    range === "7d" ? 7 : range === "90d" ? 90 : range === "all" ? null : 30;
  const sinceIso = days
    ? new Date(Date.now() - days * 86400 * 1000).toISOString()
    : null;

  let eventsQuery = supabase
    .from("discovery_events")
    .select("event_type, created_at")
    .eq("brand_id", brandId);
  if (sinceIso) eventsQuery = eventsQuery.gte("created_at", sinceIso);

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

  let campaignsQuery = supabase
    .from("campaigns")
    .select("id")
    .eq("brand_id", brandId);

  const [eventsRes, favRes, adClicksRes, campRes] = await Promise.all([
    eventsQuery,
    favQuery,
    adClicksQuery,
    campaignsQuery,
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
  const brandProfileViews = events.filter(
    (e) => e.event_type === "brand_view"
  ).length;
  const productViews = events.filter(
    (e) => e.event_type === "product_view"
  ).length;
  const officialWebsiteClicks = events.filter(
    (e) => e.event_type === "official_website_click"
  ).length;

  // Daily breakdown available on Pro plan only
  const dailyMap = new Map<string, { date: string; views: number; clicks: number }>();
  if (sub.isProActive || session.role === "admin") {
    for (const ev of events) {
      const day = ev.created_at.slice(0, 10);
      const row = dailyMap.get(day) ?? { date: day, views: 0, clicks: 0 };
      if (ev.event_type === "brand_view" || ev.event_type === "product_view") {
        row.views += 1;
      }
      if (ev.event_type === "official_website_click") {
        row.clicks += 1;
      }
      dailyMap.set(day, row);
    }
  }

  const dailySeries = Array.from(dailyMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  if (format === "csv") {
    if (!sub.isProActive && session.role !== "admin") {
      return NextResponse.json(
        { error: "Performance CSV export requires an active Pro subscription." },
        { status: 403 }
      );
    }
    const header = "metric,value\n";
    const rows = [
      `brand_profile_views,${brandProfileViews}`,
      `product_views,${productViews}`,
      `official_website_clicks,${officialWebsiteClicks}`,
      `favourite_count,${favRes.count ?? 0}`,
      `ad_impressions,${adImpressionsCount}`,
      `ad_clicks,${adClicksRes.count ?? 0}`,
    ].join("\n");

    return new NextResponse(header + rows, {
      status: 200,
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="brandora-${brandId}-analytics.csv"`,
      },
    });
  }

  return NextResponse.json({
    range,
    subscriptionPlan: sub.plan,
    isProActive: sub.isProActive,
    metrics: {
      brandProfileViews,
      productViews,
      officialWebsiteClicks,
      favouriteCount: favRes.count ?? 0,
      adImpressions: adImpressionsCount,
      adClicks: adClicksRes.count ?? 0,
    },
    dailySeries,
  });
}
