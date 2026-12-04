import { NextResponse } from "next/server";
import { slugify } from "@/lib/validation/schemas";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("dashboard.read");
  if (errorResponse || !supabase) return errorResponse!;

  const [catRes, contentRes, brandsRes, productsRes] = await Promise.all([
    supabase
      .from("categories")
      .select("*")
      .order("sort_order", { ascending: true }),
    supabase
      .from("platform_content")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase
      .from("brands")
      .select("id, name, slug, country, is_trending, approval_status")
      .eq("approval_status", "approved")
      .order("name", { ascending: true })
      .limit(100),
    supabase
      .from("products")
      .select("id, title, slug, is_trending, listing_status, brands(name)")
      .eq("listing_status", "published")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  return NextResponse.json({
    categories: catRes.data ?? [],
    contentItems: contentRes.data ?? [],
    approvedBrands: brandsRes.data ?? [],
    publishedProducts: productsRes.data ?? [],
  });
}

export async function POST(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "content.manage"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const kind = String(body.kind ?? "content");

  if (kind === "category") {
    const name = String(body.name ?? "").trim();
    const description = String(body.description ?? "").trim();
    const parentId =
      typeof body.parentId === "string" && body.parentId.trim()
        ? body.parentId.trim()
        : null;
    const countryFocus =
      typeof body.countryFocus === "string" ? body.countryFocus.trim() : null;

    if (name.length < 2) {
      return NextResponse.json(
        { error: "Category name must be at least 2 characters." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("categories")
      .insert({
        name,
        slug: slugify(name),
        description,
        parent_id: parentId,
        country_focus: countryFocus,
      })
      .select()
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message ?? "Failed to create category." },
        { status: 400 }
      );
    }

    await writeAdminAuditLog({
      actorId: session.userId,
      action: parentId ? "subcategory.created" : "category.created",
      entityType: "category",
      entityId: data.id,
      newValue: { name, parentId },
    });

    return NextResponse.json({ category: data }, { status: 201 });
  }

  // Create platform_content entry (banner, country, collection, editorial, etc.)
  const contentType = String(body.contentType ?? "");
  const title = String(body.title ?? "").trim();
  if (!title) {
    return NextResponse.json({ error: "Title is required." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("platform_content")
    .insert({
      content_type: contentType,
      title,
      subtitle: String(body.subtitle ?? "").trim(),
      body: String(body.body ?? "").trim(),
      image_url: typeof body.imageUrl === "string" ? body.imageUrl.trim() || null : null,
      link_url: typeof body.linkUrl === "string" ? body.linkUrl.trim() || null : null,
      country_code: typeof body.countryCode === "string" ? body.countryCode.trim() || null : null,
      ref_entity_id: typeof body.refEntityId === "string" ? body.refEntityId.trim() || null : null,
      created_by: session.userId,
    })
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create content item." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: `content.${contentType}_created`,
    entityType: "platform_content",
    entityId: data.id,
    newValue: { title, contentType },
  });

  return NextResponse.json({ contentItem: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "content.manage"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const kind = String(body.kind ?? "");
  const id = String(body.id ?? "").trim();
  if (!id) {
    return NextResponse.json({ error: "id is required." }, { status: 400 });
  }

  if (kind === "toggle_brand_trending") {
    const { data, error } = await supabase
      .from("brands")
      .update({ is_trending: Boolean(body.isTrending) })
      .eq("id", id)
      .select("id, name, is_trending")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAdminAuditLog({
      actorId: session.userId,
      brandId: id,
      action: "content.brand_trending_toggled",
      entityType: "brand",
      entityId: id,
      newValue: { is_trending: Boolean(body.isTrending) },
    });
    return NextResponse.json({ brand: data });
  }

  if (kind === "toggle_product_trending") {
    const { data, error } = await supabase
      .from("products")
      .update({ is_trending: Boolean(body.isTrending) })
      .eq("id", id)
      .select("id, title, is_trending")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: "content.product_trending_toggled",
      entityType: "product",
      entityId: id,
      newValue: { is_trending: Boolean(body.isTrending) },
    });
    return NextResponse.json({ product: data });
  }

  if (kind === "category") {
    const updates: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) {
      updates.name = body.name.trim();
      updates.slug = slugify(body.name.trim());
    }
    if (typeof body.description === "string") updates.description = body.description;
    if (typeof body.isActive === "boolean") updates.is_active = body.isActive;
    const { data, error } = await supabase
      .from("categories")
      .update(updates)
      .eq("id", id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ category: data });
  }

  // Toggle / edit platform_content item
  const contentUpdates: Record<string, unknown> = {};
  if (typeof body.isActive === "boolean") contentUpdates.is_active = body.isActive;
  if (typeof body.title === "string" && body.title.trim()) contentUpdates.title = body.title.trim();
  if (typeof body.subtitle === "string") contentUpdates.subtitle = body.subtitle;
  const { data, error } = await supabase
    .from("platform_content")
    .update(contentUpdates)
    .eq("id", id)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ contentItem: data });
}

export async function DELETE(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "content.manage"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim() ?? "";
  if (!id) return NextResponse.json({ error: "id is required." }, { status: 400 });

  const { error } = await supabase.from("platform_content").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "content.deleted",
    entityType: "platform_content",
    entityId: id,
  });

  return NextResponse.json({ deleted: true });
}
