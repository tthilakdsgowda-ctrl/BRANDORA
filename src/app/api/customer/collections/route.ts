import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { slugify } from "@/lib/validation/schemas";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const shareSlug = searchParams.get("shareSlug")?.trim();

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  if (shareSlug) {
    const { data: pubCol, error: pubErr } = await supabase
      .from("collections")
      .select("id, name, description, is_public, share_slug, created_at, collection_items(*, brands(slug, name), products(slug, title, price_cents, currency))")
      .eq("share_slug", shareSlug)
      .eq("is_public", true)
      .maybeSingle();

    if (pubErr || !pubCol) {
      return NextResponse.json(
        { error: "Shared collection is private or not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ collection: pubCol });
  }

  const { errorResponse, session } = await requireRole([
    "customer",
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const { data, error } = await supabase
    .from("collections")
    .select("*, collection_items(*)")
    .eq("user_id", session.userId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ collections: data ?? [] });
}

export async function POST(request: Request) {
  const { errorResponse, session } = await requireRole([
    "customer",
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

  // Branch A: Add item to an existing collection
  if (typeof body.collectionId === "string") {
    const collectionId = body.collectionId;
    const brandId = typeof body.brandId === "string" ? body.brandId : null;
    const productId = typeof body.productId === "string" ? body.productId : null;

    if (Boolean(brandId) === Boolean(productId)) {
      return NextResponse.json(
        { error: "Provide exactly one of brandId or productId." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("collection_items")
      .insert({
        collection_id: collectionId,
        user_id: session.userId,
        brand_id: brandId,
        product_id: productId,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ item: data }, { status: 201 });
  }

  // Branch B: Create a new collection
  const name = String(body.name ?? "").trim();
  const description = String(body.description ?? "").trim();
  if (!name || name.length > 80) {
    return NextResponse.json(
      { error: "Collection name (1–80 characters) is required." },
      { status: 400 }
    );
  }

  const isPublic = Boolean(body.isPublic);
  const shareSlug = isPublic
    ? `${slugify(name) || "collection"}-${Date.now().toString(36).slice(-5)}`
    : null;

  const { data, error } = await supabase
    .from("collections")
    .insert({ user_id: session.userId, name, description, is_public: isPublic, share_slug: shareSlug })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ collection: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { errorResponse, session } = await requireRole([
    "customer",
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

  const collectionId = String(body.collectionId ?? "");
  if (!collectionId) {
    return NextResponse.json({ error: "collectionId is required." }, { status: 400 });
  }

  const { data: existing } = await supabase
    .from("collections")
    .select("*")
    .eq("id", collectionId)
    .eq("user_id", session.userId)
    .single();

  if (!existing) {
    return NextResponse.json({ error: "Collection not found or forbidden." }, { status: 404 });
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) {
    updates.name = body.name.trim().slice(0, 80);
  }
  if (typeof body.description === "string") {
    updates.description = body.description.trim();
  }
  if (typeof body.isPublic === "boolean") {
    updates.is_public = body.isPublic;
    if (body.isPublic && !existing.share_slug) {
      updates.share_slug = `${slugify(String(updates.name ?? existing.name)) || "col"}-${Date.now().toString(36).slice(-5)}`;
    }
  }

  const { data: updated, error } = await supabase
    .from("collections")
    .update(updates)
    .eq("id", collectionId)
    .eq("user_id", session.userId)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ collection: updated });
}

export async function DELETE(request: Request) {
  const { errorResponse, session } = await requireRole([
    "customer",
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const collectionId = searchParams.get("collectionId");
  const itemId = searchParams.get("itemId");

  if (itemId) {
    const { error } = await supabase
      .from("collection_items")
      .delete()
      .eq("id", itemId)
      .eq("user_id", session.userId);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ deleted: true });
  }

  if (collectionId) {
    const { error } = await supabase
      .from("collections")
      .delete()
      .eq("id", collectionId)
      .eq("user_id", session.userId);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ deleted: true });
  }

  return NextResponse.json(
    { error: "Provide collectionId or itemId query param." },
    { status: 400 }
  );
}
