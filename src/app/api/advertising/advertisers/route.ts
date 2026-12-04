import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { isValidAdDestinationUrl } from "@/lib/advertising/config";
import { isValidEmail } from "@/lib/validation/schemas";
import { checkPublicRateLimit } from "@/lib/security/trust";

const VALID_BUSINESS_TYPES = new Set([
  "brand",
  "manufacturer",
  "supplier",
  "distributor",
  "agency",
  "merchant",
  "other",
]);

/**
 * GET /api/advertising/advertisers
 * Returns the authenticated user's advertiser profile + privacy notice & owned brands.
 */
export async function GET() {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const [{ data: advertiser }, { data: brands }, { data: privacySettings }] =
    await Promise.all([
      supabase
        .from("advertiser_accounts")
        .select("*")
        .eq("user_id", session.userId)
        .maybeSingle(),
      supabase
        .from("brands")
        .select("id, name, slug, country, official_url, approval_status, logo_url")
        .eq("owner_id", session.userId)
        .order("created_at", { ascending: false }),
      supabase.from("ad_privacy_settings").select("*").limit(1).maybeSingle(),
    ]);

  return NextResponse.json({
    advertiser: advertiser ?? null,
    ownedBrands: brands ?? [],
    role: session.role,
    privacySettings: privacySettings ?? null,
  });
}

/**
 * POST /api/advertising/advertisers
 * Register or update an advertiser onboarding application linked to existing profiles(id).
 */
export async function POST(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (session.accountStatus === "suspended") {
    return NextResponse.json(
      { error: "Forbidden: your user account is suspended." },
      { status: 403 }
    );
  }
  if (!checkPublicRateLimit(`adv-register:${session.userId}`, 15, 60 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many advertiser registration attempts. Try again later." },
      { status: 429 }
    );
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
  const businessType = VALID_BUSINESS_TYPES.has(String(body.businessType ?? ""))
    ? String(body.businessType)
    : "brand";
  const websiteUrl = String(body.websiteUrl ?? "").trim();
  const country = String(body.country ?? "Global").trim() || "Global";
  const contactEmail = String(body.contactEmail ?? session.email ?? "").trim();
  const brandId =
    typeof body.brandId === "string" && body.brandId.trim()
      ? body.brandId.trim()
      : null;
  const logoUrl =
    typeof body.logoUrl === "string" && body.logoUrl.trim()
      ? body.logoUrl.trim()
      : null;
  const verificationDocPath =
    typeof body.verificationDocPath === "string" && body.verificationDocPath.trim()
      ? body.verificationDocPath.trim()
      : null;
  const taxId =
    typeof body.taxId === "string" && body.taxId.trim()
      ? body.taxId.trim().slice(0, 64)
      : null;
  const termsAccepted = body.termsAccepted === true;

  if (companyName.length < 2) {
    return NextResponse.json(
      { error: "Company or brand name (min 2 chars) is required." },
      { status: 400 }
    );
  }
  if (!isValidAdDestinationUrl(websiteUrl)) {
    return NextResponse.json(
      { error: "A valid public website URL (https://...) is required." },
      { status: 400 }
    );
  }
  if (!isValidEmail(contactEmail)) {
    return NextResponse.json(
      { error: "A valid business contact email is required." },
      { status: 400 }
    );
  }
  if (!termsAccepted) {
    return NextResponse.json(
      { error: "You must accept BRANDORA Advertising Terms and Policies." },
      { status: 400 }
    );
  }

  if (brandId) {
    const { data: brand } = await supabase
      .from("brands")
      .select("id, owner_id")
      .eq("id", brandId)
      .maybeSingle();
    if (!brand || (brand.owner_id !== session.userId && session.role !== "admin")) {
      return NextResponse.json(
        { error: "Forbidden: referenced brand does not belong to your account." },
        { status: 403 }
      );
    }
  }

  const { data: existing } = await supabase
    .from("advertiser_accounts")
    .select("id, status")
    .eq("user_id", session.userId)
    .maybeSingle();

  if (existing && ["suspended", "restricted"].includes(existing.status)) {
    return NextResponse.json(
      {
        error: `Cannot update registration while account is ${existing.status}. Submit a dispute instead.`,
      },
      { status: 403 }
    );
  }

  const nowIso = new Date().toISOString();

  if (existing) {
    const { data: updated, error } = await supabase
      .from("advertiser_accounts")
      .update({
        brand_id: brandId,
        company_name: companyName,
        business_type: businessType,
        website_url: websiteUrl,
        country,
        contact_email: contactEmail,
        logo_url: logoUrl,
        verification_doc_path: verificationDocPath,
        tax_id: taxId,
        terms_accepted: true,
        terms_accepted_at: nowIso,
      })
      .eq("id", existing.id)
      .select()
      .single();

    if (error || !updated) {
      return NextResponse.json(
        { error: error?.message ?? "Failed to update advertiser profile." },
        { status: 400 }
      );
    }
    return NextResponse.json({ advertiser: updated });
  }

  const { data: created, error } = await supabase
    .from("advertiser_accounts")
    .insert({
      user_id: session.userId,
      brand_id: brandId,
      company_name: companyName,
      business_type: businessType,
      website_url: websiteUrl,
      country,
      contact_email: contactEmail,
      logo_url: logoUrl,
      verification_doc_path: verificationDocPath,
      tax_id: taxId,
      terms_accepted: true,
      terms_accepted_at: nowIso,
      status: "under_review",
    })
    .select()
    .single();

  if (error || !created) {
    return NextResponse.json(
      { error: error?.message ?? "Advertiser registration failed." },
      { status: 400 }
    );
  }

  return NextResponse.json({ advertiser: created }, { status: 201 });
}
