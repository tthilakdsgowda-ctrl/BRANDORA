import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";
import { isValidAdDestinationUrl } from "@/lib/advertising/config";
import { computePublicProfileCompleteness } from "@/lib/intelligence/engine";

/**
 * Competitor Discovery (`GET /api/intelligence/competitors`).
 * Surfaces ONLY publicly approved BRANDORA brands and curated public competitor profiles
 * with source URLs & verification timestamps. Never exposes private competitor traffic/sales.
 */
export async function GET(request: Request) {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();
  const category = (searchParams.get("category") ?? "").trim();
  const industry = (searchParams.get("industry") ?? "").trim();
  const country = (searchParams.get("country") ?? "").trim();

  let brandsQ = supabase
    .from("brands")
    .select(
      "id, slug, name, tagline, description, country, official_url, logo_url, cover_url, social_links, is_verified, updated_at, brand_categories(categories(name)), products(id, listing_status)"
    )
    .eq("approval_status", "approved")
    .order("name", { ascending: true })
    .limit(60);

  if (country && country.toLowerCase() !== "all" && country.toLowerCase() !== "global") {
    brandsQ = brandsQ.ilike("country", `%${country}%`);
  }

  let extQ = supabase
    .from("competitor_public_profiles")
    .select("*")
    .order("last_verified_at", { ascending: false })
    .limit(60);

  if (category && category.toLowerCase() !== "all") {
    extQ = extQ.ilike("category", `%${category}%`);
  }
  if (industry && industry.toLowerCase() !== "all") {
    extQ = extQ.ilike("industry", `%${industry}%`);
  }
  if (country && country.toLowerCase() !== "all" && country.toLowerCase() !== "global") {
    extQ = extQ.ilike("country", `%${country}%`);
  }

  const [brandsRes, extRes] = await Promise.all([brandsQ, extQ]);

  const publicBrands = (brandsRes.data ?? [])
    .map((b) => {
      const catNames = (Array.isArray(b.brand_categories) ? b.brand_categories : [])
        .map((bc: { categories?: { name?: string } | null }) => bc.categories?.name)
        .filter(Boolean) as string[];
      const publishedProducts = (Array.isArray(b.products) ? b.products : []).filter(
        (p: { listing_status?: string }) => p.listing_status === "published"
      ).length;
      const socialLinksCount =
        b.social_links && typeof b.social_links === "object"
          ? Object.values(b.social_links).filter((v) => typeof v === "string" && v.trim()).length
          : 0;

      return {
        id: b.id,
        slug: b.slug,
        brandName: b.name,
        websiteUrl: b.official_url,
        category: catNames[0] ?? "General",
        categories: catNames,
        industry: catNames[0] ?? "Consumer Brands",
        country: b.country,
        publicDescription: b.description || b.tagline || "",
        productCount: publishedProducts,
        socialLinksCount,
        completenessScore: computePublicProfileCompleteness(b, publishedProducts),
        isVerified: b.is_verified,
        sourceName: "BRANDORA Public Directory",
        sourceUrl: `/brands/${b.slug}`,
        capturedAt: b.updated_at,
        lastVerifiedAt: b.updated_at,
        recordType: "brandora_public",
      };
    })
    .filter((item) => {
      if (category && category.toLowerCase() !== "all") {
        const hit = item.categories.some((c) => c.toLowerCase().includes(category.toLowerCase()));
        if (!hit) return false;
      }
      if (q) {
        const hay = `${item.brandName} ${item.publicDescription} ${item.country} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  const externalRecords = (extRes.data ?? [])
    .map((e) => ({
      id: e.id,
      slug: null,
      brandName: e.brand_name,
      websiteUrl: e.website_url,
      category: e.category,
      categories: [e.category],
      industry: e.industry,
      country: e.country,
      publicDescription: e.public_description,
      productCount: e.product_count ?? 0,
      socialLinksCount: e.social_links_count ?? 0,
      completenessScore: computePublicProfileCompleteness(
        {
          description: e.public_description,
          official_url: e.website_url,
        },
        e.product_count ?? 0
      ),
      isVerified: false,
      sourceName: e.source_name,
      sourceUrl: e.source_url,
      capturedAt: e.captured_at,
      lastVerifiedAt: e.last_verified_at,
      recordType: "external_public_profile",
    }))
    .filter((item) => {
      if (!q) return true;
      return `${item.brandName} ${item.publicDescription} ${item.country} ${item.category}`
        .toLowerCase()
        .includes(q);
    });

  return NextResponse.json({
    competitors: [...publicBrands, ...externalRecords].slice(0, 50),
    privacyNotice:
      "Displays strictly public brand attributes and source provenance. Private competitor traffic, sales, or visitor analytics are never exposed.",
  });
}

export async function POST(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "brands.moderate"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const brandName = String(body.brandName ?? "").trim();
  const websiteUrl = String(body.websiteUrl ?? "").trim();
  const sourceUrl = String(body.sourceUrl ?? websiteUrl).trim();
  const sourceName = String(body.sourceName ?? "Official Brand Website").trim();
  const category = String(body.category ?? "General").trim();
  const industry = String(body.industry ?? "Consumer Brands").trim();
  const country = String(body.country ?? "Global").trim();
  const publicDescription = String(body.publicDescription ?? "").trim();
  const productCount = Math.max(0, Math.round(Number(body.productCount ?? 0)));
  const socialLinksCount = Math.max(0, Math.round(Number(body.socialLinksCount ?? 0)));

  if (
    brandName.length < 2 ||
    !isValidAdDestinationUrl(websiteUrl) ||
    !isValidAdDestinationUrl(sourceUrl)
  ) {
    return NextResponse.json(
      { error: "brandName and valid public websiteUrl & sourceUrl are required." },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("competitor_public_profiles")
    .insert({
      brand_name: brandName,
      website_url: websiteUrl,
      source_url: sourceUrl,
      source_name: sourceName,
      category,
      industry,
      country,
      public_description: publicDescription,
      product_count: productCount,
      social_links_count: socialLinksCount,
      captured_at: nowIso,
      last_verified_at: nowIso,
    })
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to store public competitor profile." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "intelligence.competitor_added",
    entityType: "competitor_public_profiles",
    entityId: data.id,
    newValue: { brandName, sourceUrl },
  });

  return NextResponse.json({ competitor: data }, { status: 201 });
}
