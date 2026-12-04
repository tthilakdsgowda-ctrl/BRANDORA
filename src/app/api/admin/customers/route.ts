import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { parsePagination } from "@/lib/validation/schemas";
import { dispatchNotification } from "@/lib/brand/serverHelpers";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  const visible = local.slice(0, 2);
  return `${visible}${"*".repeat(Math.max(2, local.length - 2))}@${domain}`;
}

export async function GET(request: Request) {
  const { errorResponse, supabase } = await requireAdminPermission(
    "customers.read"
  );
  if (errorResponse || !supabase) return errorResponse!;

  const { searchParams } = new URL(request.url);
  const { page, limit, from, to } = parsePagination(searchParams);
  const q = (searchParams.get("q") ?? "").trim();
  const status = searchParams.get("status") ?? "All";

  let query = supabase
    .from("profiles")
    .select(
      "id, email, full_name, role, account_status, suspension_reason, deletion_requested_at, region, preferred_currency, created_at",
      { count: "exact" }
    )
    .eq("role", "customer")
    .order("created_at", { ascending: false })
    .range(from, to);

  if (status !== "All") {
    query = query.eq("account_status", status);
  }
  if (q) {
    query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,region.ilike.%${q}%`);
  }

  const [{ data: customers, count, error }, { data: reports }] =
    await Promise.all([
      query,
      supabase
        .from("moderation_reports")
        .select("*")
        .eq("target_type", "customer")
        .in("status", ["open", "under_review"])
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const safeCustomers = (customers ?? []).map((c) => ({
    id: c.id,
    full_name: c.full_name,
    masked_email: maskEmail(c.email),
    account_status: c.account_status,
    suspension_reason: c.suspension_reason,
    deletion_requested_at: c.deletion_requested_at,
    region: c.region,
    preferred_currency: c.preferred_currency,
    created_at: c.created_at,
  }));

  return NextResponse.json({
    customers: safeCustomers,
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
    "customers.manage"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const customerId = String(body.customerId ?? "").trim();
  const action = String(body.action ?? "");
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  const reportId =
    typeof body.reportId === "string" ? body.reportId.trim() : null;

  if (!customerId || !action) {
    return NextResponse.json(
      { error: "customerId and action are required." },
      { status: 400 }
    );
  }

  if (["suspend", "approve_deletion"].includes(action) && reason.length < 3) {
    return NextResponse.json(
      { error: "A clear reason (min 3 characters) is required for suspension or deletion." },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  const writer = admin ?? supabase;

  const { data: before } = await writer
    .from("profiles")
    .select("id, role, account_status, suspension_reason")
    .eq("id", customerId)
    .single();

  if (!before || before.role !== "customer") {
    return NextResponse.json(
      { error: "Customer account not found." },
      { status: 404 }
    );
  }

  if (action === "resolve_report" && reportId) {
    await writer
      .from("moderation_reports")
      .update({
        status: body.resolution === "dismissed" ? "dismissed" : "resolved",
        resolution_note: reason || "Reviewed by Support Admin",
        resolved_by: session.userId,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", reportId);

    await writeAdminAuditLog({
      actorId: session.userId,
      action: "customer_report.resolved",
      entityType: "moderation_report",
      entityId: reportId,
      reason: reason || "Reviewed by administrator",
    });

    return NextResponse.json({ resolved: true });
  }

  const updates: Record<string, unknown> = {};
  if (action === "suspend") {
    updates.account_status = "suspended";
    updates.suspension_reason = reason;
  } else if (action === "restore") {
    updates.account_status = "active";
    updates.suspension_reason = null;
  } else if (action === "approve_deletion") {
    updates.account_status = "deleted";
    updates.suspension_reason = reason;
    updates.full_name = "Deleted User";
  } else {
    return NextResponse.json({ error: "Unsupported customer action." }, { status: 400 });
  }

  const { data: updated, error } = await writer
    .from("profiles")
    .update(updates)
    .eq("id", customerId)
    .select("id, account_status, suspension_reason")
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "Customer update failed." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: `customer.${action}`,
    entityType: "profile",
    entityId: customerId,
    previousValue: { account_status: before.account_status },
    newValue: { account_status: updated.account_status },
    reason: reason || null,
  });

  if (action === "suspend" || action === "restore") {
    await dispatchNotification({
      userId: customerId,
      type: "account_activity",
      title:
        action === "suspend"
          ? "Account suspended by BRANDORA Trust & Safety"
          : "Account access restored",
      message:
        reason ||
        `Your customer account status was updated to ${updated.account_status}.`,
      linkUrl: "/dashboard/customer",
    });
  }

  return NextResponse.json({ customer: updated });
}
