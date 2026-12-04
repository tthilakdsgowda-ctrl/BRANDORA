import { NextResponse } from "next/server";
import { parsePagination } from "@/lib/validation/schemas";
import { requireAdminPermission } from "@/lib/admin/rbac";

export async function GET(request: Request) {
  const { errorResponse, supabase } = await requireAdminPermission("audit.read");
  if (errorResponse || !supabase) return errorResponse!;

  const { searchParams } = new URL(request.url);
  const { page, limit, from, to } = parsePagination(searchParams);
  const actionFilter = (searchParams.get("action") ?? "").trim();
  const entityType = (searchParams.get("entityType") ?? "All").trim();

  let query = supabase
    .from("audit_logs")
    .select(
      "id, actor_id, brand_id, action, entity_type, entity_id, previous_value, new_value, reason, metadata, created_at, profiles:actor_id(email, admin_role)",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (actionFilter) {
    query = query.ilike("action", `%${actionFilter}%`);
  }
  if (entityType !== "All") {
    query = query.eq("entity_type", entityType);
  }

  const { data, count, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    logs: data ?? [],
    pagination: {
      page,
      limit,
      total: count ?? 0,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / limit)),
    },
  });
}
