import { NextResponse } from "next/server";
import { parsePagination } from "@/lib/validation/schemas";
import { dispatchNotification } from "@/lib/brand/serverHelpers";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";

export async function GET(request: Request) {
  const { errorResponse, supabase } = await requireAdminPermission("products.read");
  if (errorResponse || !supabase) return errorResponse!;

  const { searchParams } = new URL(request.url);
  const { page, limit, from, to } = parsePagination(searchParams);
  const q = (searchParams.get("q") ?? "").trim();
  const status = searchParams.get("status") ?? "All";

  let query = supabase
    .from("products")
    .select(
      "id, brand_id, category_id, slug, title, price_cents, currency, availability, listing_status, is_trending, created_at, brands(id, name, owner_id), categories(name)",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (status !== "All") {
    query = query.eq("listing_status", status);
  }
  if (q) {
    query = query.ilike("title", `%${q}%`);
  }

  const [{ data: products, count, error }, { data: allTitles }, { data: reports }] =
    await Promise.all([
      query,
      supabase.from("products").select("id, title"),
      supabase
        .from("moderation_reports")
        .select("*")
        .eq("target_type", "product")
        .in("status", ["open", "under_review"])
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const titleCounts = new Map<string, number>();
  for (const row of allTitles ?? []) {
    const norm = row.title.trim().toLowerCase();
    titleCounts.set(norm, (titleCounts.get(norm) ?? 0) + 1);
  }

  return NextResponse.json({
    products: (products ?? []).map((p) => ({
      ...p,
      isPotentialDuplicate:
        (titleCounts.get(p.title.trim().toLowerCase()) ?? 0) > 1,
    })),
    reports: reports ?? [],
    pagination: {
      page,
      limit,
      total: count ?? 0,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / limit)),
    },
  });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "products.moderate"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const productId = String(body.productId ?? "").trim();
  const action = String(body.action ?? "");
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  const reportId =
    typeof body.reportId === "string" ? body.reportId.trim() : null;

  if (action === "resolve_report" && reportId) {
    await supabase
      .from("moderation_reports")
      .update({
        status: body.resolution === "dismissed" ? "dismissed" : "resolved",
        resolution_note: reason || "Reviewed by product moderation",
        resolved_by: session.userId,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", reportId);

    await writeAdminAuditLog({
      actorId: session.userId,
      action: "product_report.resolved",
      entityType: "moderation_report",
      entityId: reportId,
      reason: reason || null,
    });
    return NextResponse.json({ resolved: true });
  }

  if (!productId || !["approve", "reject", "draft"].includes(action)) {
    return NextResponse.json(
      { error: "productId and valid action (approve, reject, draft) are required." },
      { status: 400 }
    );
  }

  if (action === "reject" && reason.length < 3) {
    return NextResponse.json(
      { error: "A clear rejection reason (min 3 chars) is required." },
      { status: 400 }
    );
  }

  const { data: before } = await supabase
    .from("products")
    .select("id, brand_id, title, listing_status, brands(owner_id)")
    .eq("id", productId)
    .single();

  if (!before) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  const nextStatus =
    action === "approve" ? "published" : action === "reject" ? "rejected" : "draft";

  const { data: updated, error } = await supabase
    .from("products")
    .update({ listing_status: nextStatus })
    .eq("id", productId)
    .select()
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "Product moderation failed." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    brandId: before.brand_id,
    action: `product.${nextStatus}`,
    entityType: "product",
    entityId: before.id,
    previousValue: { listing_status: before.listing_status },
    newValue: { listing_status: nextStatus },
    reason: reason || null,
  });

  const ownerId = (before as unknown as { brands?: { owner_id?: string } }).brands?.owner_id;
  if (ownerId) {
    await dispatchNotification({
      userId: ownerId,
      type: "product_moderation",
      title: `Product "${before.title}" ${nextStatus}`,
      message: reason || `Product listing status updated to ${nextStatus}.`,
    });
  }

  return NextResponse.json({ product: updated });
}

export async function DELETE(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "products.moderate"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  const { searchParams } = new URL(request.url);
  const productId = searchParams.get("productId")?.trim() ?? "";
  const reason = searchParams.get("reason")?.trim() ?? "";

  if (!productId || reason.length < 3) {
    return NextResponse.json(
      { error: "productId and reason (min 3 chars) query parameters are required." },
      { status: 400 }
    );
  }

  const { data: before } = await supabase
    .from("products")
    .select("id, brand_id, title, slug, listing_status")
    .eq("id", productId)
    .single();

  if (!before) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  const { error } = await supabase.from("products").delete().eq("id", productId);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    brandId: before.brand_id,
    action: "product.removed_by_admin",
    entityType: "product",
    entityId: before.id,
    previousValue: {
      title: before.title,
      slug: before.slug,
      listing_status: before.listing_status,
    },
    newValue: { deleted: true },
    reason,
  });

  return NextResponse.json({ deleted: true });
}
