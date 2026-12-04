import { NextResponse } from "next/server";
import { parsePagination } from "@/lib/validation/schemas";
import { dispatchNotification } from "@/lib/brand/serverHelpers";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";

export async function GET(request: Request) {
  const { errorResponse, supabase } = await requireAdminPermission("brands.read");
  if (errorResponse || !supabase) return errorResponse!;

  const { searchParams } = new URL(request.url);
  const { page, limit, from, to } = parsePagination(searchParams);
  const q = (searchParams.get("q") ?? "").trim();
  const status = searchParams.get("status") ?? "All";

  let query = supabase
    .from("brands")
    .select(
      "id, owner_id, slug, name, country, official_url, business_email, contact_person, approval_status, is_verified, is_trending, created_at, subscriptions(plan, status, billing_cycle), brand_verification_requests(id, status, business_registration_number, created_at)",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (status !== "All") {
    query = query.eq("approval_status", status);
  }
  if (q) {
    query = query.or(`name.ilike.%${q}%,country.ilike.%${q}%,business_email.ilike.%${q}%`);
  }

  const { data: brands, count, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const brandIds = (brands ?? []).map((b) => b.id);
  const { data: logs } =
    brandIds.length > 0
      ? await supabase
          .from("audit_logs")
          .select("id, brand_id, action, reason, created_at")
          .in("brand_id", brandIds)
          .order("created_at", { ascending: false })
          .limit(100)
      : { data: [] };

  const historyMap = new Map<string, typeof logs>();
  for (const row of logs ?? []) {
    if (!row.brand_id) continue;
    const list = historyMap.get(row.brand_id) ?? [];
    if (list.length < 5) list.push(row);
    historyMap.set(row.brand_id, list);
  }

  return NextResponse.json({
    brands: (brands ?? []).map((b) => ({
      ...b,
      activityHistory: historyMap.get(b.id) ?? [],
    })),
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
    "brands.moderate"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const brandId = String(body.brandId ?? "").trim();
  const action = String(body.action ?? "");
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";

  if (!brandId || !action) {
    return NextResponse.json(
      { error: "brandId and action are required." },
      { status: 400 }
    );
  }

  if (
    ["suspend", "reject", "reject_verification"].includes(action) &&
    reason.length < 3
  ) {
    return NextResponse.json(
      { error: "A clear reason (min 3 characters) is required for this action." },
      { status: 400 }
    );
  }

  const { data: before } = await supabase
    .from("brands")
    .select("id, owner_id, name, approval_status, is_verified")
    .eq("id", brandId)
    .single();

  if (!before) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  const updates: Record<string, unknown> = {};
  if (action === "approve") updates.approval_status = "approved";
  else if (action === "under_review") updates.approval_status = "under_review";
  else if (action === "reject") {
    updates.approval_status = "rejected";
    updates.is_verified = false;
  } else if (action === "suspend") {
    updates.approval_status = "suspended";
    updates.is_verified = false;
  } else if (action === "restore") {
    updates.approval_status = "approved";
  } else if (action === "verify") {
    if (before.approval_status !== "approved") {
      return NextResponse.json(
        { error: "Approve the brand before granting verified status." },
        { status: 409 }
      );
    }
    const verifiedAt = new Date();
    const expiresAt = new Date(verifiedAt.getTime() + 365 * 24 * 60 * 60 * 1000);
    updates.is_verified = true;
    updates.verified_at = verifiedAt.toISOString();
    updates.verification_expires_at = expiresAt.toISOString();
    updates.re_review_required = false;
  } else if (action === "reject_verification") {
    updates.is_verified = false;
    updates.re_review_required = false;
  } else if (action === "re_review") {
    updates.re_review_required = true;
    updates.is_verified = false;
  } else {
    return NextResponse.json({ error: "Unsupported brand action." }, { status: 400 });
  }

  const { data: updated, error } = await supabase
    .from("brands")
    .update(updates)
    .eq("id", brandId)
    .select()
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "Brand update failed." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    brandId: before.id,
    action: `brand.${action}`,
    entityType: "brand",
    entityId: before.id,
    previousValue: {
      approval_status: before.approval_status,
      is_verified: before.is_verified,
    },
    newValue: {
      approval_status: updated.approval_status,
      is_verified: updated.is_verified,
    },
    reason: reason || null,
  });

  await dispatchNotification({
    userId: before.owner_id,
    type: action.includes("verify") ? "verification_decision" : "brand_registration",
    title: `Brand "${before.name}" updated (${action.replace("_", " ")})`,
    message:
      reason ||
      `Platform moderation set brand status to ${updated.approval_status}.`,
  });

  return NextResponse.json({ brand: updated });
}
