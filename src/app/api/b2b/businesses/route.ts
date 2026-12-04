import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { checkPublicRateLimit, validateSafeExternalUrl } from "@/lib/security/trust";
import { isValidEmail, parsePagination, slugify } from "@/lib/validation/schemas";
import { SAMPLE_B2B_DIRECTORY } from "@/lib/b2b/network";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const { page, limit, from, to } = parsePagination(searchParams);

  const country = searchParams.get("country")?.trim() || "";
  const industry = searchParams.get("industry")?.trim() || "";
  const category = searchParams.get("category")?.trim() || "";
  const productType = searchParams.get("productType")?.trim() || "";
  const businessType = searchParams.get("businessType")?.trim() || "";
  const verifiedOnly = searchParams.get("verifiedOnly") === "true";
  const maxMoqRaw = searchParams.get("maxMoq");
  const maxMoq = maxMoqRaw ? Number(maxMoqRaw) : null;
  const q = searchParams.get("q")?.trim() || "";
  const mine = searchParams.get("mine") === "1";

  const supabase = await createSupabaseServerClient();
  const { session } = await getSessionContext();

  if (mine) {
    if (!session || !supabase) {
      return NextResponse.json({ businesses: [], products: [], total: 0 });
    }
    const { data: myBiz } = await supabase
      .from("business_profiles")
      .select("*, business_products(*)")
      .eq("owner_id", session.userId)
      .order("created_at", { ascending: false });

    return NextResponse.json({
      businesses: myBiz ?? [],
      total: (myBiz ?? []).length,
      source: "database",
    });
  }

  if (supabase) {
    let query = supabase
      .from("business_profiles")
      .select("*, business_products(id, title, product_type, moq, currency, unit_price_cents)", {
        count: "exact",
      })
      .eq("approval_status", "approved");

    if (country) query = query.ilike("country", `%${country}%`);
    if (industry) query = query.ilike("industry", `%${industry}%`);
    if (category) query = query.eq("category_slug", category);
    if (businessType) query = query.ilike("business_type", `%${businessType}%`);
    if (verifiedOnly) query = query.eq("verification_status", "verified");
    if (maxMoq !== null && Number.isFinite(maxMoq) && maxMoq > 0) {
      query = query.lte("min_order_quantity", maxMoq);
    }
    if (q) {
      query = query.or(
        `company_name.ilike.%${q}%,description.ilike.%${q}%,capabilities.ilike.%${q}%,country.ilike.%${q}%`
      );
    }

    const { data, count, error } = await query
      .order("is_sponsored", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, to);

    if (!error && data && data.length > 0) {
      const filtered = productType
        ? data.filter((b) =>
            (b.business_products ?? []).some((p: { product_type?: string }) =>
              (p.product_type ?? "").toLowerCase().includes(productType.toLowerCase())
            )
          )
        : data;

      return NextResponse.json({
        businesses: filtered,
        total: count ?? filtered.length,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil((count ?? filtered.length) / limit)),
        source: "database",
      });
    }
  }

  // Fallback illustrative directory ONLY when database has no approved records or is unconfigured
  const fallback = SAMPLE_B2B_DIRECTORY.filter((b) => {
    if (country && !b.country.toLowerCase().includes(country.toLowerCase())) return false;
    if (industry && !b.industry.toLowerCase().includes(industry.toLowerCase())) return false;
    if (category && b.categorySlug !== category) return false;
    if (businessType && !b.businessType.toLowerCase().includes(businessType.toLowerCase())) {
      return false;
    }
    if (verifiedOnly && b.verificationStatus !== "verified") return false;
    if (maxMoq !== null && Number.isFinite(maxMoq) && b.minOrderQuantity > maxMoq) return false;
    if (
      productType &&
      !b.products.some((p) => p.productType.toLowerCase().includes(productType.toLowerCase()))
    ) {
      return false;
    }
    if (q) {
      const text = `${b.companyName} ${b.description} ${b.capabilities} ${b.country}`.toLowerCase();
      if (!text.includes(q.toLowerCase())) return false;
    }
    return true;
  });

  return NextResponse.json({
    businesses: fallback.slice(from, to + 1),
    total: fallback.length,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(fallback.length / limit)),
    source: "sample_directory",
  });
}

export async function POST(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  if (!checkPublicRateLimit(`b2b-reg:${session.userId}`, 5, 15 * 60 * 1000)) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const companyName = String(body.companyName ?? "").trim();
  const country = String(body.country ?? "").trim();
  const industry = String(body.industry ?? "Consumer Goods").trim();
  const categorySlug = String(body.categorySlug ?? "suppliers").trim();
  const businessType = String(body.businessType ?? "Supplier").trim();
  const officialUrl = String(body.officialUrl ?? "").trim();
  const contactEmail = String(body.contactEmail ?? "").trim().toLowerCase();
  const contactPhone = String(body.contactPhone ?? "").trim();
  const description = String(body.description ?? "").trim();
  const capabilities = String(body.capabilities ?? "").trim();
  const minOrderQuantity = Math.max(1, Number(body.minOrderQuantity ?? 50) || 50);
  const moqUnit = String(body.moqUnit ?? "units").trim();

  if (companyName.length < 2 || country.length < 2) {
    return NextResponse.json(
      { error: "companyName and country are required." },
      { status: 400 }
    );
  }
  const urlCheck = validateSafeExternalUrl(officialUrl);
  if (!urlCheck.safe) {
    return NextResponse.json({ error: urlCheck.reason ?? "Invalid website URL." }, { status: 400 });
  }
  if (!isValidEmail(contactEmail)) {
    return NextResponse.json({ error: "Valid business contactEmail is required." }, { status: 400 });
  }

  const slug = `${slugify(companyName)}-${Date.now().toString(36).slice(-4)}`;

  const { data: created, error } = await supabase
    .from("business_profiles")
    .insert({
      owner_id: session.userId,
      slug,
      company_name: companyName,
      country,
      industry,
      category_slug: categorySlug,
      business_type: businessType,
      description,
      official_url: officialUrl,
      contact_email: contactEmail,
      contact_phone: contactPhone,
      capabilities,
      min_order_quantity: minOrderQuantity,
      moq_unit: moqUnit,
      approval_status: "pending",
      verification_status: "unverified",
      listing_tier: "free",
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ business: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const businessId = String(body.businessId ?? "");
  const action = String(body.action ?? "update_profile");
  if (!businessId) {
    return NextResponse.json({ error: "businessId is required." }, { status: 400 });
  }

  const { data: owned } = await supabase
    .from("business_profiles")
    .select("*")
    .eq("id", businessId)
    .eq("owner_id", session.userId)
    .single();

  if (!owned) {
    return NextResponse.json({ error: "Forbidden or business not found." }, { status: 403 });
  }

  if (action === "add_product") {
    const title = String(body.title ?? "").trim();
    const productType = String(body.productType ?? "Wholesale Supply").trim();
    const moq = Math.max(1, Number(body.moq ?? owned.min_order_quantity) || 1);
    const unitPriceCents = body.unitPriceCents ? Math.max(0, Number(body.unitPriceCents)) : null;

    if (title.length < 2) {
      return NextResponse.json({ error: "Product title required." }, { status: 400 });
    }

    const { data: product, error } = await supabase
      .from("business_products")
      .insert({
        business_id: businessId,
        title,
        product_type: productType,
        description: String(body.description ?? "").trim(),
        moq,
        unit_price_cents: unitPriceCents,
        currency: String(body.currency ?? "USD").slice(0, 3).toUpperCase(),
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ product }, { status: 201 });
  }

  if (action === "request_verification") {
    const registrationNumber = String(body.registrationNumber ?? "").trim();
    const officialDomain = String(body.officialDomain ?? owned.official_url).trim();
    const evidencePath = body.evidencePath ? String(body.evidencePath) : null;

    if (registrationNumber.length < 2) {
      return NextResponse.json(
        { error: "Business registration / tax number required." },
        { status: 400 }
      );
    }

    const { data: verReq, error } = await supabase
      .from("business_verification_requests")
      .insert({
        business_id: businessId,
        submitted_by: session.userId,
        registration_number: registrationNumber,
        official_domain: officialDomain,
        evidence_path: evidencePath,
        notes: String(body.notes ?? "").trim(),
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await supabase
      .from("business_profiles")
      .update({ verification_status: "pending" })
      .eq("id", businessId);

    return NextResponse.json({ verificationRequest: verReq }, { status: 201 });
  }

  // Update mutable profile fields (never allows self-approving or self-verifying)
  const updates: Record<string, unknown> = {};
  if (typeof body.description === "string") updates.description = body.description.trim();
  if (typeof body.capabilities === "string") updates.capabilities = body.capabilities.trim();
  if (typeof body.contactPhone === "string") updates.contact_phone = body.contactPhone.trim();
  if (body.minOrderQuantity !== undefined) {
    updates.min_order_quantity = Math.max(1, Number(body.minOrderQuantity) || 1);
  }
  if (typeof body.logoUrl === "string" && body.logoUrl.trim()) {
    const check = validateSafeExternalUrl(body.logoUrl.trim());
    if (!check.safe) return NextResponse.json({ error: check.reason }, { status: 400 });
    updates.logo_url = body.logoUrl.trim();
  }

  const { data: updated, error } = await supabase
    .from("business_profiles")
    .update(updates)
    .eq("id", businessId)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ business: updated });
}
