import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getSessionContext,
  requireRole,
  supabaseNotConfiguredResponse,
} from "@/lib/auth/session";
import {
  isValidEmail,
  isValidHttpUrl,
  parsePagination,
  slugify,
} from "@/lib/validation/schemas";
import { dispatchNotification, recordAuditLog } from "@/lib/brand/serverHelpers";

export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const { page, limit, from, to } = parsePagination(searchParams);
  const q = (searchParams.get("q") ?? "").trim();
  const country = searchParams.get("country");
  const verifiedOnly = searchParams.get("verified") === "true";
  const mineOnly = searchParams.get("mine") === "true";

  let query = supabase
    .from("brands")
    .select(
      "id, owner_id, slug, name, tagline, description, country, founded_year, official_url, business_email, contact_person, contact_phone, logo_url, cover_url, social_links, approval_status, is_verified, is_trending, created_at, brand_categories(category_id)",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (mineOnly) {
    const { session } = await getSessionContext();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required for mine=true." },
        { status: 401 }
      );
    }
    query = query.eq("owner_id", session.userId);
  } else {
    query = query.eq("approval_status", "approved");
  }

  if (country && country !== "All") {
    query = query.eq("country", country);
  }
  if (verifiedOnly) {
    query = query.eq("is_verified", true);
  }
  if (q) {
    query = query.or(
      `name.ilike.%${q}%,tagline.ilike.%${q}%,country.ilike.%${q}%`
    );
  }

  const { data, count, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    brands: data ?? [],
    pagination: {
      page,
      limit,
      total: count ?? 0,
      totalPages: Math.ceil((count ?? 0) / limit),
    },
  });
}

export async function POST(request: Request) {
  const { errorResponse, session } = await requireRole([
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const name = String(body.name ?? "").trim();
  const country = String(body.country ?? "").trim();
  const officialUrl = String(body.officialUrl ?? "").trim();
  const businessEmail = String(body.businessEmail ?? "").trim();
  const contactPerson = String(body.contactPerson ?? "").trim();
  const contactPhone = String(body.contactPhone ?? "").trim();
  const tagline = String(body.tagline ?? "").trim();
  const description = String(body.description ?? "").trim();
  const logoUrl = typeof body.logoUrl === "string" ? body.logoUrl.trim() : null;
  const coverUrl = typeof body.coverUrl === "string" ? body.coverUrl.trim() : null;
  const submitStatus = body.submitStatus === "draft" ? "draft" : "submitted";

  const socialLinks =
    body.socialLinks && typeof body.socialLinks === "object"
      ? (body.socialLinks as Record<string, string>)
      : {};
  const categoryIds = Array.isArray(body.categoryIds)
    ? body.categoryIds.filter((id): id is string => typeof id === "string")
    : [];

  if (name.length < 2) {
    return NextResponse.json(
      { error: "Brand name must be at least 2 characters." },
      { status: 400 }
    );
  }
  if (!country) {
    return NextResponse.json(
      { error: "Country of origin is required." },
      { status: 400 }
    );
  }
  if (!isValidHttpUrl(officialUrl)) {
    return NextResponse.json(
      { error: "Valid official website URL (https://...) is required." },
      { status: 400 }
    );
  }
  if (businessEmail && !isValidEmail(businessEmail)) {
    return NextResponse.json(
      { error: "Please enter a valid business email address." },
      { status: 400 }
    );
  }
  for (const [k, urlVal] of Object.entries(socialLinks)) {
    if (urlVal && !isValidHttpUrl(urlVal)) {
      return NextResponse.json(
        { error: `Invalid social media URL for ${k}.` },
        { status: 400 }
      );
    }
  }

  const baseSlug = slugify(name) || `brand-${Date.now()}`;

  const { data: brand, error } = await supabase
    .from("brands")
    .insert({
      owner_id: session.userId,
      slug: `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      tagline,
      description,
      country,
      official_url: officialUrl,
      business_email: businessEmail,
      contact_person: contactPerson,
      contact_phone: contactPhone,
      logo_url: logoUrl,
      cover_url: coverUrl,
      social_links: socialLinks,
      approval_status: submitStatus,
      is_verified: false,
    })
    .select()
    .single();

  if (error || !brand) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create brand." },
      { status: 400 }
    );
  }

  if (categoryIds.length > 0) {
    await supabase.from("brand_categories").insert(
      categoryIds.map((categoryId) => ({
        brand_id: brand.id,
        category_id: categoryId,
      }))
    );
  }

  await recordAuditLog(supabase, {
    brandId: brand.id,
    action: submitStatus === "submitted" ? "brand.submitted" : "brand.draft_created",
    entityType: "brand",
    entityId: brand.id,
    metadata: { name, country },
  });

  await dispatchNotification({
    userId: session.userId,
    type: "brand_registration",
    title:
      submitStatus === "submitted"
        ? `Brand "${brand.name}" submitted for review`
        : `Draft saved for "${brand.name}"`,
    message:
      submitStatus === "submitted"
        ? "An administrator will review your brand listing before it appears publicly."
        : "Complete your profile and submit when ready for review.",
  });

  return NextResponse.json({ brand }, { status: 201 });
}
