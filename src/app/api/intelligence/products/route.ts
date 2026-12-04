import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  computeCtr,
  METRIC_DEFINITIONS,
  resolveBrandAnalyticsCapabilities,
  resolveDateWindow,
} from "@/lib/intelligence/engine";

/**
 * Product-Level Performance Analytics Endpoint (`GET /api/intelligence/products`).
 * Validates brand ownership, supports category, country, and date range filters.
 */
export async function GET(request: Request) {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get("brandId");
  const categoryId = searchParams.get("categoryId");
  const country = searchParams.get("country")?.trim().toUpperCase();
  const range = searchParams.get("range") ?? "30d";
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  if (!brandId) {
    return NextResponse.json({ error: "brandId is required." }, { status: 400 });
  }

  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id, name")
    .eq("id", brandId)
    .single();

  if (!brand || (brand.owner_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const caps = await resolveBrandAnalyticsCapabilities(supabase, brandId, session.role);
  const { sinceIso, untilIso, label } = resolveDateWindow({
    range,
    from,
    to,
    maxHistoricalDays: session.role === "admin" ? undefined : caps.historicalDaysLimit,
  });

  let prodQ = supabase
    .from("products")
    .select("id, title, slug, category_id, listing_status, categories(name)")
    .eq("brand_id", brandId)
    .order("created_at", { ascending: false })
    .limit(caps.maxTrackedProducts);

  if (categoryId) prodQ = prodQ.eq("category_id", categoryId);

  let evQ = supabase
    .from("analytics_events")
    .select("event_type, product_id, anonymous_session_id, country_code, created_at")
    .eq("brand_id", brandId)
    .not("product_id", "is", null);

  if (sinceIso) evQ = evQ.gte("created_at", sinceIso);
  if (untilIso) evQ = evQ.lte("created_at", untilIso);
  if (country && country !== "GLOBAL") evQ = evQ.eq("country_code", country);

  let rollQ = supabase
    .from("daily_product_metrics")
    .select("*")
    .eq("brand_id", brandId);
  if (sinceIso) rollQ = rollQ.gte("metric_date", sinceIso.slice(0, 10));
  if (untilIso) rollQ = rollQ.lte("metric_date", untilIso.slice(0, 10));

  const [prodRes, evRes, rollRes] = await Promise.all([prodQ, evQ, rollQ]);
  const prodList = prodRes.data ?? [];
  const events = evRes.data ?? [];
  const rollups = rollRes.data ?? [];
  const prodIds = prodList.map((p) => p.id);

  const favMap = new Map<string, number>();
  if (prodIds.length > 0) {
    const { data: favs } = await supabase
      .from("favourites")
      .select("product_id")
      .in("product_id", prodIds);
    for (const f of favs ?? []) {
      if (f.product_id) favMap.set(f.product_id, (favMap.get(f.product_id) ?? 0) + 1);
    }
  }

  const products = prodList.map((p) => {
    const pEvents = events.filter((e) => e.product_id === p.id);
    const pRoll = rollups.filter((r) => r.product_id === p.id);
    const impressions = pRoll.reduce((a, r) => a + (r.product_impressions ?? 0), 0);
    const rawViews = pEvents.filter((e) => e.event_type === "product_viewed").length;
    const rollViews = pRoll.reduce((a, r) => a + (r.product_views ?? 0), 0);
    const views = country ? rawViews : Math.max(rollViews, rawViews);
    const rawClicks = pEvents.filter((e) => e.event_type === "website_outbound_click").length;
    const rollClicks = pRoll.reduce((a, r) => a + (r.outbound_clicks ?? 0), 0);
    const outboundClicks = country ? rawClicks : Math.max(rollClicks, rawClicks);
    const saves = Math.max(
      favMap.get(p.id) ?? 0,
      pEvents.filter((e) => e.event_type === "product_saved").length
    );
    const uniqueSessions = new Set(pEvents.map((e) => e.anonymous_session_id)).size;

    const catRel = p.categories as unknown as { name?: string } | null;
    return {
      id: p.id,
      title: p.title,
      slug: p.slug,
      category: catRel?.name ?? "General",
      listingStatus: p.listing_status,
      impressions,
      views,
      uniqueSessions,
      outboundClicks,
      saves,
      engagementRatePercent: computeCtr(outboundClicks + saves, views),
    };
  });

  products.sort((a, b) => b.views + b.outboundClicks - (a.views + a.outboundClicks));

  return NextResponse.json({
    brandId,
    periodLabel: label,
    countryFilter: country || "ALL",
    products,
    metricDefinitions: METRIC_DEFINITIONS,
  });
}
