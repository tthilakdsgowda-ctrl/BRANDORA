import { NextResponse } from "next/server";
import { BRANDS, CATEGORIES, PRODUCTS } from "@/data/catalog";
import {
  computeBrandDiscoveryScore,
  computeProductDiscoveryScore,
} from "@/lib/discovery/engine";
import { getSessionContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const queryInterests = (searchParams.get("interests") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  let interests = queryInterests;
  let personalizationEnabled = true;

  const { configured, session } = await getSessionContext();
  const supabase = configured ? await createSupabaseServerClient() : null;

  if (supabase && session && interests.length === 0) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("interests, privacy_consent")
      .eq("id", session.userId)
      .single();

    const consent = profile?.privacy_consent as {
      personalization?: boolean;
    } | null;
    if (consent && consent.personalization === false) {
      personalizationEnabled = false;
    } else if (Array.isArray(profile?.interests)) {
      interests = profile.interests;
    }
  }

  if (!personalizationEnabled) {
    return NextResponse.json({
      personalized: false,
      personalizationEnabled: false,
      interests: [],
      brands: [],
      similarBrands: [],
      newDiscoveries: [],
      products: [],
      popularCategories: CATEGORIES.slice(0, 6),
      message: "Personalized recommendations are paused in your privacy settings.",
    });
  }

  const interestSet = new Set(interests.map((i) => i.toLowerCase()));

  let dbFollowedBrands: Array<{ id: string; slug: string; name: string; country: string }> = [];
  let dbSavedCollections: Array<{ id: string; name: string; share_slug: string | null }> = [];

  if (supabase && session) {
    const [{ data: favs }, { data: cols }] = await Promise.all([
      supabase
        .from("favourites")
        .select("brands(id, slug, name, country)")
        .eq("user_id", session.userId)
        .not("brand_id", "is", null)
        .limit(6),
      supabase
        .from("collections")
        .select("id, name, share_slug")
        .eq("user_id", session.userId)
        .limit(6),
    ]);
    dbFollowedBrands = (favs ?? [])
      .map((f) => f.brands as unknown as { id: string; slug: string; name: string; country: string } | null)
      .filter((b): b is NonNullable<typeof b> => Boolean(b));
    dbSavedCollections = cols ?? [];
  }

  // Query live DB brands/products first if populated
  if (supabase) {
    const [{ data: dbBrands }, { data: dbProducts }] = await Promise.all([
      supabase
        .from("brands")
        .select("id, slug, name, country, tagline, official_url, is_verified, is_trending, created_at")
        .eq("approval_status", "approved")
        .order("created_at", { ascending: false })
        .limit(12),
      supabase
        .from("products")
        .select(
          "id, slug, title, price_cents, currency, availability, official_store_url, is_featured, is_trending, categories(name), brands!inner(id, slug, name, country, approval_status)"
        )
        .eq("listing_status", "published")
        .eq("brands.approval_status", "approved")
        .order("created_at", { ascending: false })
        .limit(12),
    ]);

    if ((dbBrands && dbBrands.length > 0) || (dbProducts && dbProducts.length > 0)) {
      const mappedBrands = (dbBrands ?? []).map((b) => ({
        id: b.id,
        slug: b.slug,
        name: b.name,
        country: b.country,
        tagline: b.tagline,
        officialUrl: b.official_url,
        isVerified: Boolean(b.is_verified),
        isSponsored: false,
      }));
      const mappedProducts = (dbProducts ?? []).map((p) => {
        const bRel = Array.isArray(p.brands) ? p.brands[0] : p.brands;
        const cRel = Array.isArray(p.categories) ? p.categories[0] : p.categories;
        return {
          id: p.id,
          slug: p.slug,
          title: p.title,
          brandName: (bRel as { name?: string })?.name ?? "",
          brandSlug: (bRel as { slug?: string })?.slug ?? "",
          category: (cRel as { name?: string })?.name ?? "General",
          price: Number(((p.price_cents ?? 0) / 100).toFixed(2)),
          currency: p.currency ?? "USD",
          availability: p.availability ?? "in_stock",
          officialStoreUrl: p.official_store_url,
          isSponsored: false,
        };
      });

      return NextResponse.json({
        source: "database",
        personalized: interestSet.size > 0,
        personalizationEnabled: true,
        interests,
        brands: mappedBrands.slice(0, 4),
        similarBrands: mappedBrands.slice(2, 6),
        newDiscoveries: mappedBrands.slice(0, 4),
        products: mappedProducts.slice(0, 4),
        trendingProducts: mappedProducts.filter((p) => p.availability === "in_stock").slice(0, 4),
        similarProducts: mappedProducts.slice(0, 4),
        popularCategories: CATEGORIES.slice(0, 6),
        followedBrands: dbFollowedBrands,
        savedCollections: dbSavedCollections,
      });
    }
  }

  const recommendedBrands = (
    interestSet.size > 0
      ? BRANDS.filter((b) => interestSet.has(b.category.toLowerCase()))
      : BRANDS
  )
    .sort((a, b) => computeBrandDiscoveryScore(b) - computeBrandDiscoveryScore(a))
    .slice(0, 4);

  const recommendedIds = new Set(recommendedBrands.map((b) => b.id));
  const similarBrands = BRANDS.filter((b) => !recommendedIds.has(b.id)).slice(0, 4);
  const newDiscoveries = BRANDS.filter((b) => b.isNew || b.isEmerging).slice(0, 4);

  const recommendedProducts = (
    interestSet.size > 0
      ? PRODUCTS.filter((p) => interestSet.has(p.category.toLowerCase()))
      : PRODUCTS
  )
    .sort(
      (a, b) => computeProductDiscoveryScore(b) - computeProductDiscoveryScore(a)
    )
    .slice(0, 4);

  const trendingProducts = [...PRODUCTS]
    .filter((p) => p.isTrending)
    .slice(0, 4);

  return NextResponse.json({
    source: "sample_catalog",
    personalized: interestSet.size > 0,
    personalizationEnabled: true,
    interests,
    brands: recommendedBrands,
    similarBrands,
    newDiscoveries,
    products: recommendedProducts,
    trendingProducts,
    similarProducts: recommendedProducts.slice(0, 4),
    popularCategories: CATEGORIES.slice(0, 6),
    followedBrands: dbFollowedBrands,
    savedCollections: dbSavedCollections,
  });
}
