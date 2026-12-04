import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  ADMIN_ROLE_LABELS,
  ADMIN_ROLE_PERMISSIONS,
  requireAdminPermission,
  writeAdminAuditLog,
} from "@/lib/admin/rbac";
import type { AdminSubRole } from "@/lib/auth/session";

const VALID_ADMIN_ROLES = new Set<AdminSubRole>([
  "super_admin",
  "admin",
  "moderator",
  "finance_admin",
  "support_admin",
]);

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("roles.manage");
  if (errorResponse || !supabase) return errorResponse!;

  const { data: admins, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, admin_role, account_status, created_at")
    .eq("role", "admin")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    admins: admins ?? [],
    roleMatrix: Object.entries(ADMIN_ROLE_PERMISSIONS).map(([roleKey, perms]) => ({
      roleKey,
      label: ADMIN_ROLE_LABELS[roleKey as AdminSubRole],
      permissions: Array.from(perms),
    })),
  });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "roles.manage"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const targetUserId = String(body.userId ?? "").trim();
  const targetEmail = String(body.email ?? "").trim().toLowerCase();
  const adminRole = body.adminRole ? (String(body.adminRole) as AdminSubRole) : null;
  const baseRole = body.role ? String(body.role) : "admin";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";

  if ((!targetUserId && !targetEmail) || reason.length < 3) {
    return NextResponse.json(
      { error: "userId (or email) and reason (min 3 chars) are required." },
      { status: 400 }
    );
  }
  if (!["customer", "brand_owner", "admin"].includes(baseRole)) {
    return NextResponse.json({ error: "Invalid base role." }, { status: 400 });
  }
  if (baseRole === "admin" && (!adminRole || !VALID_ADMIN_ROLES.has(adminRole))) {
    return NextResponse.json(
      { error: "Valid adminRole is required when granting admin privileges." },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  const writer = admin ?? supabase;

  const lookup = targetUserId
    ? await writer
        .from("profiles")
        .select("id, email, role, admin_role")
        .eq("id", targetUserId)
        .single()
    : await writer
        .from("profiles")
        .select("id, email, role, admin_role")
        .eq("email", targetEmail)
        .single();

  const before = lookup.data;
  if (!before) {
    return NextResponse.json({ error: "User profile not found." }, { status: 404 });
  }

  if (before.id === session.userId && (baseRole !== "admin" || adminRole !== "super_admin")) {
    return NextResponse.json(
      { error: "Super Admin cannot self-demote from this endpoint." },
      { status: 400 }
    );
  }

  const { data: updated, error } = await writer
    .from("profiles")
    .update({
      role: baseRole,
      admin_role: baseRole === "admin" ? adminRole : null,
    })
    .eq("id", before.id)
    .select("id, email, full_name, role, admin_role, account_status")
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to update admin role." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "admin_role.updated",
    entityType: "profile",
    entityId: before.id,
    previousValue: { role: before.role, admin_role: before.admin_role },
    newValue: { role: updated.role, admin_role: updated.admin_role },
    reason,
  });

  return NextResponse.json({ admin: updated });
}
