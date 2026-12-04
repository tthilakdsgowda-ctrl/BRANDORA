import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCached, setCached } from "@/lib/discovery/cache";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const days = Math.min(90, Math.max(7, Number(searchParams.get("days") ?? 30) || 30));

  const cacheKey = `ai:trends:${days}`;
  const cached = getCached<Record<string, unknown>>(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({
      days,
      source: "unconfigured",
      scope: "Internal BRANDORA Platform Data (Distinct from External Market Research)",
      popularSearches: [],
      risingSearchInterest: [],
      trendingCategories: [],
      mostViewedBrands: [],
      exploredProducts: [],
      countryEngagement: [],
    });
  }

  const sinceIso = new Date(Date.now() - days * 86400 * 1000).toISOString();
  const midIso = new Date(Date.now() - (days / 2) * 86400 * 1000).toISOString();

  const [{ data: events }, { data: brands }, { data: products }] = await Promise.all([
    supabase
      .from("discovery_events")
      .select("event_type, search_query, brand_id, product_id, created_at")
      .gte("created_at", sinceIso)
      .limit(8000),
    supabase
      .from("brands")
      .select("id, name, slug, country, is_trending")
      .eq("approval_status", "approved")
      .limit(500),
    supabase
      .from("products")
      .select("id, title, slug, categories(name)")
      .eq("listing_status", "published")
      .limit(500),
  ]);

  const brandMap = new Map((brands ?? []).map((b) => [b.id, b]));
  const productMap = new Map((products ?? []).map((p) => [p.id, p]));

  const searchCounts = new Map<string, number>();
  const recentSearch = new Map<string, number>();
  const prevSearch = new Map<string, number>();
  const brandViews = new Map<string, number>();
  const productViews = new Map<string, number>();
  const categoryHits = new Map<string, number>();
  const countryHits = new Map<string, number>();

  for (const ev of events ?? []) {
    if (ev.event_type === "search_query" && ev.search_query) {
      const q = ev.search_query.trim().toLowerCase();
      if (!q) continue;
      searchCounts.set(q, (searchCounts.get(q) ?? 0) + 1);
      if (ev.created_at >= midIso) {
        recentSearch.set(q, (recentSearch.get(q) ?? 0) + 1);
      } else {
        prevSearch.set(q, (prevSearch.get(q) ?? 0) + 1);
      }
    }
    if (ev.brand_id) {
      const b = brandMap.get(ev.brand_id);
      if (ev.event_type === "brand_view" || ev.event_type === "official_website_click") {
        brandViews.set(ev.brand_id, (brandViews.get(ev.brand_id) ?? 0) + 1);
        if (b?.country) {
          countryHits.set(b.country, (countryHits.get(b.country) ?? 0) + 1);
        }
      }
    }
    if (ev.product_id && ev.event_type === "product_view") {
      productViews.set(ev.product_id, (productViews.get(ev.product_id) ?? 0) + 1);
      const p = productMap.get(ev.product_id);
      const cRel = p ? (Array.isArray(p.categories) ? p.categories[0] : p.categories) : null;
      const catName = (cRel as { name?: string } | null)?.name;
      if (catName) categoryHits.set(catName, (categoryHits.get(catName) ?? 0) + 1);
    }
  }

  const risingSearchInterest = Array.from(recentSearch.entries())
    .map(([query, rec]) => {
      const prev = prevSearch.get(query) ?? 0;
      return { query, recentCount: rec, priorCount: prev, netGrowth: rec - prev };
    })
    .filter((r) => r.netGrowth > 0)
    .sort((a, b) => b.netGrowth - a.netGrowth)
    .slice(0, 10);

  const payload = {
    days,
    source: "database",
    scope: "Internal BRANDORA Platform Data (Distinct from External Market Research)",
    popularSearches: Array.from(searchCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([query, count]) => ({ query, count })),
    risingSearchInterest,
    trendingCategories: Array.from(categoryHits.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([category, engagement]) => ({ category, engagement })),
    mostViewedBrands: Array.from(brandViews.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([id, views]) => ({
        brandId: id,
        name: brandMap.get(id)?.name ?? id,
        slug: brandMap.get(id)?.slug ?? "",
        country: brandMap.get(id)?.country ?? "",
        views,
      })),
    exploredProducts: Array.from(productViews.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([id, views]) => ({
        productId: id,
        title: productMap.get(id)?.title ?? id,
        slug: productMap.get(id)?.slug ?? "",
        views,
      })),
    countryEngagement: Array.from(countryHits.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([country, engagement]) => ({ country, engagement })),
  };

  setCached(cacheKey, payload, 120 * 1000);
  return NextResponse.json({ ...payload, cached: false });
}
