import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  computeCohortBenchmarks,
  computePublicProfileCompleteness,
  MIN_BENCHMARK_COHORT_SIZE,
  resolveBrandAnalyticsCapabilities,
} from "@/lib/intelligence/engine";

/**
 * Brand Comparison & Anonymized Cohort Benchmarking (`GET /api/intelligence/compare`).
 * - Compares owned brand vs a target public brand ONLY using public metadata.
 * - Aggregates cohort benchmarks ONLY when cohort_size >= MIN_BENCHMARK_COHORT_SIZE (5).
 * - Strictly prevents leaking another brand's private traffic or engagement counts.
 */
export async function GET(request: Request) {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get("brandId");
  const competitorId = searchParams.get("competitorId");

  if (!brandId) {
    return NextResponse.json({ error: "brandId is required." }, { status: 400 });
  }

  const { data: ownBrand } = await supabase
    .from("brands")
    .select(
      "id, owner_id, slug, name, tagline, description, country, official_url, logo_url, cover_url, social_links, is_verified, brand_categories(category_id, categories(name, slug)), products(id, listing_status)"
    )
    .eq("id", brandId)
    .single();

  if (
    !ownBrand ||
    (ownBrand.owner_id !== session.userId && session.role !== "admin")
  ) {
    return NextResponse.json(
      { error: "Forbidden: cannot run comparison for another owner's brand." },
      { status: 403 }
    );
  }

  const caps = await resolveBrandAnalyticsCapabilities(supabase, brandId, session.role);

  const summarizePublicBrand = (b: typeof ownBrand) => {
    const categories = (Array.isArray(b.brand_categories) ? b.brand_categories : [])
      .map((bc: { categories?: { name?: string; slug?: string } | null }) => bc.categories)
      .filter(Boolean) as { name: string; slug: string }[];
    const publishedProducts = (Array.isArray(b.products) ? b.products : []).filter(
      (p: { listing_status?: string }) => p.listing_status === "published"
    ).length;
    const socialCount =
      b.social_links && typeof b.social_links === "object"
        ? Object.values(b.social_links).filter((v) => typeof v === "string" && v.trim()).length
        : 0;

    return {
      id: b.id,
      name: b.name,
      slug: b.slug,
      country: b.country,
      officialUrl: b.official_url,
      isVerified: b.is_verified,
      productCount: publishedProducts,
      categoryCoverage: categories.map((c) => c.name),
      primaryCategorySlug: categories[0]?.slug ?? "all",
      socialLinksCount: socialCount,
      completenessScore: computePublicProfileCompleteness(b, publishedProducts),
    };
  };

  const ownPublic = summarizePublicBrand(ownBrand);

  // Target Competitor Public Summary (never loads competitor's private analytics!)
  let competitorPublic = null;
  if (competitorId) {
    const { data: compBrand } = await supabase
      .from("brands")
      .select(
        "id, slug, name, tagline, description, country, official_url, logo_url, cover_url, social_links, is_verified, brand_categories(category_id, categories(name, slug)), products(id, listing_status)"
      )
      .eq("id", competitorId)
      .eq("approval_status", "approved")
      .maybeSingle();

    if (compBrand) {
      competitorPublic = summarizePublicBrand(compBrand as typeof ownBrand);
    } else {
      const { data: extComp } = await supabase
        .from("competitor_public_profiles")
        .select("*")
        .eq("id", competitorId)
        .maybeSingle();
      if (extComp) {
        competitorPublic = {
          id: extComp.id,
          name: extComp.brand_name,
          slug: null,
          country: extComp.country,
          officialUrl: extComp.website_url,
          isVerified: false,
          productCount: extComp.product_count ?? 0,
          categoryCoverage: [extComp.category],
          primaryCategorySlug: "all",
          socialLinksCount: extComp.social_links_count ?? 0,
          completenessScore: computePublicProfileCompleteness(
            { description: extComp.public_description, official_url: extComp.website_url },
            extComp.product_count ?? 0
          ),
          sourceUrl: extComp.source_url,
        };
      }
    }
  }

  // Anonymized Benchmarking Cohort (requires benchmarkingEnabled plan & cohortSize >= 5)
  let benchmarkResult: ReturnType<typeof computeCohortBenchmarks> & {
    gatedByPlan?: boolean;
    methodology: string;
  } = {
    meetsThreshold: false,
    cohortSize: 0,
    minCohortThreshold: MIN_BENCHMARK_COHORT_SIZE,
    benchmarks: null,
    methodology:
      `Anonymized category/platform averages across at least ${MIN_BENCHMARK_COHORT_SIZE} approved brands. No individual competitor traffic or sales metrics are exposed.`,
  };

  if (!caps.benchmarkingEnabled && session.role !== "admin") {
    benchmarkResult = { ...benchmarkResult, gatedByPlan: true };
  } else {
    const { data: precomputed } = await supabase
      .from("benchmark_cohorts")
      .select("*")
      .in("category_slug", [ownPublic.primaryCategorySlug, "all"])
      .order("cohort_size", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (precomputed && precomputed.cohort_size >= (precomputed.min_cohort_threshold ?? MIN_BENCHMARK_COHORT_SIZE)) {
      benchmarkResult = {
        meetsThreshold: true,
        cohortSize: precomputed.cohort_size,
        minCohortThreshold: precomputed.min_cohort_threshold ?? MIN_BENCHMARK_COHORT_SIZE,
        benchmarks: precomputed.aggregated_metrics as NonNullable<ReturnType<typeof computeCohortBenchmarks>["benchmarks"]>,
        methodology: benchmarkResult.methodology,
      };
    } else {
      // Compute safely on the server via admin client only if threshold >= 5 is satisfied
      const admin = createSupabaseAdminClient();
      if (admin) {
        const sinceDate = new Date(Date.now() - 30 * 86400 * 1000).toISOString().slice(0, 10);
        const [{ data: cohortBrands }, { data: rollupRows }] = await Promise.all([
          admin
            .from("brands")
            .select("id, products(id, listing_status)")
            .eq("approval_status", "approved")
            .limit(200),
          admin
            .from("daily_brand_metrics")
            .select("brand_id, profile_views, product_views, outbound_clicks")
            .gte("metric_date", sinceDate),
        ]);

        const rollMap = new Map<string, { profileViews: number; productViews: number; outboundClicks: number }>();
        for (const r of rollupRows ?? []) {
          const cur = rollMap.get(r.brand_id) ?? { profileViews: 0, productViews: 0, outboundClicks: 0 };
          cur.profileViews += r.profile_views ?? 0;
          cur.productViews += r.product_views ?? 0;
          cur.outboundClicks += r.outbound_clicks ?? 0;
          rollMap.set(r.brand_id, cur);
        }

        const cohortInput = (cohortBrands ?? []).map((cb) => {
          const stats = rollMap.get(cb.id) ?? { profileViews: 0, productViews: 0, outboundClicks: 0 };
          const pCount = (Array.isArray(cb.products) ? cb.products : []).filter(
            (p: { listing_status?: string }) => p.listing_status === "published"
          ).length;
          return { ...stats, productCount: pCount };
        });

        const computed = computeCohortBenchmarks(cohortInput, MIN_BENCHMARK_COHORT_SIZE);
        benchmarkResult = { ...computed, methodology: benchmarkResult.methodology };
      }
    }
  }

  return NextResponse.json({
    ownBrand: ownPublic,
    competitor: competitorPublic,
    benchmarking: benchmarkResult,
  });
}
