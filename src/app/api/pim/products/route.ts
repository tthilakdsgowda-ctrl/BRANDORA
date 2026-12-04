import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { parsePagination } from "@/lib/validation/schemas";
import { validateSafeExternalUrl } from "@/lib/security/trust";
import { recordAuditLog } from "@/lib/brand/serverHelpers";
import { computeProductQualityScore } from "@/lib/pim/core";

export async function GET(request: Request) {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const { page, limit, from, to } = parsePagination(searchParams);
  const brandId = searchParams.get("brandId")?.trim();
  const q = searchParams.get("q")?.trim() || "";
  const incompleteOnly = searchParams.get("incompleteOnly") === "true";
  const brokenOnly = searchParams.get("brokenOnly") === "true";

  if (!brandId) {
    return NextResponse.json({ error: "brandId is required." }, { status: 400 });
  }

  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id")
    .eq("id", brandId)
    .single();

  if (!brand || (brand.owner_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  let query = supabase
    .from("products")
    .select("*, categories(name), product_variations(*)", { count: "exact" })
    .eq("brand_id", brandId)
    .order("updated_at", { ascending: false })
    .range(from, to);

  if (q) query = query.or(`title.ilike.%${q}%,sku.ilike.%${q}%,model_number.ilike.%${q}%`);
  if (incompleteOnly) query = query.lt("quality_score", 85);
  if (brokenOnly) query = query.eq("has_broken_url", true);

  const { data, count, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const { data: qualityCfg } = await supabase
    .from("pim_quality_configs")
    .select("weights")
    .limit(1)
    .maybeSingle();

  const enriched = (data ?? []).map((p) => ({
    ...p,
    qualityReport: computeProductQualityScore(
      {
        ...p,
        variation_count: Array.isArray(p.product_variations) ? p.product_variations.length : 0,
      },
      qualityCfg?.weights ?? undefined
    ),
  }));

  return NextResponse.json({
    products: enriched,
    pagination: {
      page,
      limit,
      total: count ?? 0,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / limit)),
    },
  });
}

export async function PATCH(request: Request) {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const brandId = String(body.brandId ?? "");
  const action = String(body.action ?? "bulk_update");

  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id")
    .eq("id", brandId)
    .single();

  if (!brand || (brand.owner_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  if (action === "add_variation") {
    const productId = String(body.productId ?? "");
    const sku = String(body.sku ?? "").trim();
    const priceCents = Math.max(0, Number(body.priceCents ?? 0));
    if (!productId || !sku) {
      return NextResponse.json({ error: "productId and variation SKU required." }, { status: 400 });
    }

    const { data: variation, error } = await supabase
      .from("product_variations")
      .insert({
        product_id: productId,
        sku,
        size: String(body.size ?? "").trim(),
        color: String(body.color ?? "").trim(),
        model_variant: String(body.modelVariant ?? "").trim(),
        price_cents: priceCents,
        currency: String(body.currency ?? "USD").slice(0, 3).toUpperCase(),
        availability: String(body.availability ?? "in_stock"),
        stock_quantity: body.stockQuantity !== undefined ? Number(body.stockQuantity) : null,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ variation }, { status: 201 });
  }

  // Bulk update selected products with change audit trail in product_history
  const productIds = Array.isArray(body.productIds) ? body.productIds.map(String) : [];
  if (productIds.length === 0 || productIds.length > 200) {
    return NextResponse.json(
      { error: "Provide 1 to 200 productIds per bulk update batch." },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {};
  if (body.priceDollars !== undefined && body.priceDollars !== "") {
    updates.price_cents = Math.max(0, Math.round(Number(body.priceDollars) * 100));
  }
  if (typeof body.availability === "string" && body.availability) {
    updates.availability = body.availability;
  }
  if (typeof body.subcategory === "string") updates.subcategory = body.subcategory.trim();
  if (typeof body.countryCode === "string") updates.country_code = body.countryCode.trim();
  if (typeof body.officialStoreUrl === "string" && body.officialStoreUrl.trim()) {
    const check = validateSafeExternalUrl(body.officialStoreUrl.trim());
    if (!check.safe) return NextResponse.json({ error: check.reason }, { status: 400 });
    updates.official_store_url = body.officialStoreUrl.trim();
    updates.has_broken_url = false;
  }

  const { data: beforeRows } = await supabase
    .from("products")
    .select("id, price_cents, availability, description, image_url")
    .eq("brand_id", brandId)
    .in("id", productIds);

  const { data: updatedRows, error } = await supabase
    .from("products")
    .update(updates)
    .eq("brand_id", brandId)
    .in("id", productIds)
    .select("id, price_cents, availability, description, image_url");

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const historyEntries = (beforeRows ?? []).map((before) => ({
    product_id: before.id,
    brand_id: brandId,
    changed_by: session.userId,
    change_source: "manual",
    previous_price_cents: before.price_cents,
    new_price_cents:
      (updates.price_cents as number | undefined) ?? before.price_cents,
    previous_availability: before.availability,
    new_availability:
      (updates.availability as string | undefined) ?? before.availability,
    previous_description: before.description,
    new_description: before.description,
    previous_image_url: before.image_url,
    new_image_url: before.image_url,
  }));

  if (historyEntries.length > 0) {
    await supabase.from("product_history").insert(historyEntries);
  }

  await recordAuditLog(supabase, {
    brandId,
    action: "pim.bulk_edit",
    entityType: "products",
    newValue: { updatedCount: (updatedRows ?? []).length, updates },
  });

  return NextResponse.json({ updatedCount: (updatedRows ?? []).length });
}
