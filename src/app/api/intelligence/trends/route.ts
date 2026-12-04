import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  computeCtr,
  MIN_SEARCH_THRESHOLD,
  resolveDateWindow,
} from "@/lib/intelligence/engine";

/**
 * Aggregated Category & Search Trend Intelligence (`GET /api/intelligence/trends`).
 * - Applies MIN_SEARCH_THRESHOLD (>= 3 searches) to protect individual privacy.
 * - Explicitly marks platform activity as BRANDORA trends (not global market demand).
 */
export async function GET(request: Request) {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "30d";
  const categoryId = searchParams.get("categoryId");
  const { sinceIso, label } = resolveDateWindow({ range });
  const sinceDate = sinceIso ? sinceIso.slice(0, 10) : null;

  let catQ = supabase
    .from("category_metrics")
    .select("category_id, metric_date, views, searches, engagement_count, categories(id, name, slug)");
  if (sinceDate) catQ = catQ.gte("metric_date", sinceDate);
  if (categoryId) catQ = catQ.eq("category_id", categoryId);

  let searchQ = supabase
    .from("search_trends_aggregated")
    .select("normalized_search_term, category_id, metric_date, search_count, result_count, engagement_count, product_view_count, categories(name)")
    .order("search_count", { ascending: false })
    .limit(500);
  if (sinceDate) searchQ = searchQ.gte("metric_date", sinceDate);
  if (categoryId) searchQ = searchQ.eq("category_id", categoryId);

  const [catRes, searchRes] = await Promise.all([catQ, searchQ]);

  // Aggregate categories across date window
  const catMap = new Map<
    string,
    { id: string; name: string; slug: string; views: number; searches: number; engagementCount: number }
  >();
  for (const row of catRes.data ?? []) {
    const rel = row.categories as unknown as { id: string; name: string; slug: string } | null;
    const key = row.category_id;
    const cur = catMap.get(key) ?? {
      id: key,
      name: rel?.name ?? "Category",
      slug: rel?.slug ?? "category",
      views: 0,
      searches: 0,
      engagementCount: 0,
    };
    cur.views += row.views ?? 0;
    cur.searches += row.searches ?? 0;
    cur.engagementCount += row.engagement_count ?? 0;
    catMap.set(key, cur);
  }

  const categories = Array.from(catMap.values())
    .map((c) => ({
      ...c,
      trendScore: c.views + c.searches * 2 + c.engagementCount * 3,
      scopeNote: "Trend within BRANDORA discovery activity",
    }))
    .sort((a, b) => b.trendScore - a.trendScore);

  // Aggregate search terms & enforce MIN_SEARCH_THRESHOLD for non-admins (and default privacy)
  const termMap = new Map<
    string,
    {
      term: string;
      categoryName: string;
      searchCount: number;
      avgResultCount: number;
      engagementCount: number;
      samples: number;
    }
  >();

  for (const s of searchRes.data ?? []) {
    const key = s.normalized_search_term;
    const catRel = s.categories as unknown as { name?: string } | null;
    const cur = termMap.get(key) ?? {
      term: key,
      categoryName: catRel?.name ?? "All",
      searchCount: 0,
      avgResultCount: 0,
      engagementCount: 0,
      samples: 0,
    };
    cur.searchCount += s.search_count ?? 0;
    cur.avgResultCount += s.result_count ?? 0;
    cur.engagementCount += s.engagement_count ?? 0;
    cur.samples += 1;
    termMap.set(key, cur);
  }

  const threshold = session.role === "admin" ? 1 : MIN_SEARCH_THRESHOLD;
  const searchTrends = Array.from(termMap.values())
    .filter((t) => t.searchCount >= threshold)
    .map((t) => ({
      term: t.term,
      categoryName: t.categoryName,
      searchCount: t.searchCount,
      avgResultCount: Math.round(t.avgResultCount / Math.max(1, t.samples)),
      engagementCount: t.engagementCount,
      engagementRatePercent: computeCtr(t.engagementCount, t.searchCount),
    }))
    .sort((a, b) => b.searchCount - a.searchCount)
    .slice(0, 25);

  const lowResultSearches = searchTrends.filter((t) => t.avgResultCount <= 2);

  return NextResponse.json({
    periodLabel: label,
    disclaimer:
      "Trends reflect aggregated activity strictly within BRANDORA and do not represent total global market demand.",
    minSearchAggregationThreshold: MIN_SEARCH_THRESHOLD,
    popularCategories: categories.slice(0, 12),
    emergingCategories: categories.slice().reverse().slice(0, 6),
    searchTrends,
    lowResultSearches,
  });
}
