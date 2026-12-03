import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { isValidEmail, isValidHttpUrl } from "@/lib/validation/schemas";
import { dispatchNotification, recordAuditLog } from "@/lib/brand/serverHelpers";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { slug } = await params;

  const { data: brand, error } = await supabase
    .from("brands")
    .select("*, brand_categories(category_id)")
    .eq("slug", slug)
    .single();

  if (error || !brand) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  const { data: products } = await supabase
    .from("products")
    .select("*, product_images(*)")
    .eq("brand_id", brand.id)
    .order("created_at", { ascending: false });

  return NextResponse.json({ brand, products: products ?? [] });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { errorResponse, session } = await requireRole([
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { slug } = await params;

  const { data: existing } = await supabase
    .from("brands")
    .select("id, owner_id, approval_status, name")
    .eq("slug", slug)
    .single();

  if (
    !existing ||
    (existing.owner_id !== session.userId && session.role !== "admin")
  ) {
    return NextResponse.json(
      { error: "Brand not found or unauthorized." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (session.role !== "admin" && "is_verified" in body) {
    return NextResponse.json(
      { error: "Only administrators can change verification status." },
      { status: 403 }
    );
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim().length >= 2) {
    updates.name = body.name.trim();
  }
  if (typeof body.tagline === "string") updates.tagline = body.tagline.trim();
  if (typeof body.description === "string") {
    updates.description = body.description.trim();
  }
  if (typeof body.country === "string" && body.country.trim()) {
    updates.country = body.country.trim();
  }
  if (typeof body.officialUrl === "string") {
    if (!isValidHttpUrl(body.officialUrl)) {
      return NextResponse.json(
        { error: "Invalid official website URL." },
        { status: 400 }
      );
    }
    updates.official_url = body.officialUrl.trim();
  }
  if (typeof body.businessEmail === "string") {
    if (body.businessEmail.trim() && !isValidEmail(body.businessEmail)) {
      return NextResponse.json(
        { error: "Invalid business email address." },
        { status: 400 }
      );
    }
    updates.business_email = body.businessEmail.trim();
  }
  if (typeof body.contactPerson === "string") {
    updates.contact_person = body.contactPerson.trim();
  }
  if (typeof body.contactPhone === "string") {
    updates.contact_phone = body.contactPhone.trim();
  }
  if (typeof body.logoUrl === "string") updates.logo_url = body.logoUrl;
  if (typeof body.coverUrl === "string") updates.cover_url = body.coverUrl;
  if (body.socialLinks && typeof body.socialLinks === "object") {
    for (const [k, urlVal] of Object.entries(
      body.socialLinks as Record<string, string>
    )) {
      if (urlVal && !isValidHttpUrl(urlVal)) {
        return NextResponse.json(
          { error: `Invalid social URL for ${k}.` },
          { status: 400 }
        );
      }
    }
    updates.social_links = body.socialLinks;
  }

  // Owners may submit a draft/rejected brand for review
  if (body.submitForReview === true) {
    if (!["draft", "rejected"].includes(existing.approval_status)) {
      return NextResponse.json(
        { error: "Only draft or rejected brands can be submitted for review." },
        { status: 400 }
      );
    }
    updates.approval_status = "submitted";
  }

  const { data, error } = await supabase
    .from("brands")
    .update(updates)
    .eq("id", existing.id)
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Brand update failed." },
      { status: 400 }
    );
  }

  if (Array.isArray(body.categoryIds)) {
    const cleanCats = body.categoryIds.filter(
      (id): id is string => typeof id === "string"
    );
    await supabase.from("brand_categories").delete().eq("brand_id", existing.id);
    if (cleanCats.length > 0) {
      await supabase.from("brand_categories").insert(
        cleanCats.map((categoryId) => ({
          brand_id: existing.id,
          category_id: categoryId,
        }))
      );
    }
  }

  await recordAuditLog(supabase, {
    brandId: existing.id,
    action: body.submitForReview ? "brand.submitted" : "brand.profile_updated",
    entityType: "brand",
    entityId: existing.id,
  });

  if (body.submitForReview) {
    await dispatchNotification({
      userId: existing.owner_id,
      type: "brand_registration",
      title: `Brand "${existing.name}" submitted for review`,
      message: "Your brand profile is queued for administrator review.",
    });
  }

  return NextResponse.json({ brand: data });
}
