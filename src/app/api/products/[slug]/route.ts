import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { isValidHttpUrl } from "@/lib/validation/schemas";
import { recordAuditLog } from "@/lib/brand/serverHelpers";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { slug } = await params;

  const { data: product, error } = await supabase
    .from("products")
    .select("*, brands(*), product_images(*), reviews(*)")
    .eq("slug", slug)
    .single();

  if (error || !product) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  return NextResponse.json({ product });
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
    .from("products")
    .select("id, brand_id, listing_status, brands!inner(owner_id, approval_status)")
    .eq("slug", slug)
    .single();

  const brandRel = (
    existing as unknown as {
      brands?: { owner_id?: string; approval_status?: string };
    }
  )?.brands;

  if (
    !existing ||
    (brandRel?.owner_id !== session.userId && session.role !== "admin")
  ) {
    return NextResponse.json(
      { error: "Product not found or forbidden." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.title === "string" && body.title.trim().length >= 2) {
    updates.title = body.title.trim();
  }
  if (typeof body.description === "string") {
    updates.description = body.description.trim();
  }
  if (typeof body.price === "number" && body.price >= 0) {
    updates.price_cents = Math.round(body.price * 100);
  }
  if (
    typeof body.currency === "string" &&
    ["USD", "EUR", "GBP"].includes(body.currency.toUpperCase())
  ) {
    updates.currency = body.currency.toUpperCase();
  }
  if (typeof body.availability === "string") {
    updates.availability = body.availability;
  }
  if (typeof body.categoryId === "string" && body.categoryId) {
    updates.category_id = body.categoryId;
  }
  if (typeof body.officialStoreUrl === "string") {
    if (!isValidHttpUrl(body.officialStoreUrl)) {
      return NextResponse.json({ error: "Invalid store URL." }, { status: 400 });
    }
    updates.official_store_url = body.officialStoreUrl.trim();
  }

  // Publish / Unpublish controls
  if (typeof body.listingStatus === "string") {
    if (session.role === "admin") {
      updates.listing_status = body.listingStatus;
    } else if (["draft", "archived", "pending"].includes(body.listingStatus)) {
      updates.listing_status = body.listingStatus;
    } else if (body.listingStatus === "published") {
      // Owner can only publish directly if parent brand is already approved
      if (brandRel?.approval_status !== "approved") {
        return NextResponse.json(
          {
            error:
              "Your brand must be approved by an administrator before publishing live products.",
          },
          { status: 403 }
        );
      }
      updates.listing_status = "published";
    }
  }

  const { data, error } = await supabase
    .from("products")
    .update(updates)
    .eq("id", existing.id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (
    body.image &&
    typeof (body.image as { storagePath?: unknown }).storagePath === "string" &&
    typeof (body.image as { publicUrl?: unknown }).publicUrl === "string"
  ) {
    const img = body.image as { storagePath: string; publicUrl: string };
    await supabase.from("product_images").insert({
      product_id: existing.id,
      storage_path: img.storagePath,
      public_url: img.publicUrl,
      alt_text: data.title,
      is_primary: true,
    });
  }

  await recordAuditLog(supabase, {
    brandId: existing.brand_id,
    action:
      updates.listing_status === "published"
        ? "product.published"
        : updates.listing_status === "draft"
        ? "product.unpublished"
        : "product.updated",
    entityType: "product",
    entityId: existing.id,
  });

  return NextResponse.json({ product: data });
}

export async function DELETE(
  _request: Request,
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
    .from("products")
    .select("id, brand_id, title, brands!inner(owner_id)")
    .eq("slug", slug)
    .single();

  const brandOwner = (
    existing as unknown as { brands?: { owner_id?: string } }
  )?.brands?.owner_id;

  if (
    !existing ||
    (brandOwner !== session.userId && session.role !== "admin")
  ) {
    return NextResponse.json(
      { error: "Product not found or forbidden." },
      { status: 403 }
    );
  }

  await recordAuditLog(supabase, {
    brandId: existing.brand_id,
    action: "product.deleted",
    entityType: "product",
    entityId: existing.id,
    metadata: { title: existing.title },
  });

  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", existing.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ deleted: true });
}
