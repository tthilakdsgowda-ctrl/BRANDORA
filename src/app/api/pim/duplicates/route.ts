import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { parsePagination } from "@/lib/validation/schemas";
import { recordAuditLog } from "@/lib/brand/serverHelpers";

export async function GET(request: Request) {
  const { errorResponse, session } = await requireRole(["brand_owner", "admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const { page, limit, from, to } = parsePagination(searchParams);
  const brandId = searchParams.get("brandId")?.trim();
  const status = searchParams.get("status")?.trim() || "pending_review";

  if (!brandId) {
    return NextResponse.json({ error: "brandId is required." }, { status: 400 });
  }

  let query = supabase
    .from("pim_duplicate_candidates")
    .select(
      "*, product_a:products!product_a_id(id, title, sku, official_store_url, listing_status), product_b:products!product_b_id(id, title, sku, official_store_url, listing_status)",
      { count: "exact" }
    )
    .eq("brand_id", brandId)
    .eq("status", status)
    .order("confidence_score", { ascending: false })
    .range(from, to);

  const { data, count, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({
    duplicates: data ?? [],
    pagination: { page, limit, total: count ?? 0 },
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

  const candidateId = String(body.candidateId ?? "");
  const decision = String(body.decision ?? "");
  if (
    !candidateId ||
    !["kept_separate", "dismissed", "confirmed_duplicate_merged"].includes(decision)
  ) {
    return NextResponse.json({ error: "Valid candidateId and decision required." }, { status: 400 });
  }

  const { data: cand } = await supabase
    .from("pim_duplicate_candidates")
    .select("*, brands!inner(owner_id)")
    .eq("id", candidateId)
    .single();

  const bRel = Array.isArray(cand?.brands) ? cand.brands[0] : cand?.brands;
  if (
    !cand ||
    ((bRel as { owner_id?: string } | null)?.owner_id !== session.userId &&
      session.role !== "admin")
  ) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  // Only archive product_b when user explicitly confirms duplicate merge
  if (decision === "confirmed_duplicate_merged" && cand.product_b_id) {
    await supabase
      .from("products")
      .update({ listing_status: "archived" })
      .eq("id", cand.product_b_id)
      .eq("brand_id", cand.brand_id);
  }

  const { data: updated, error } = await supabase
    .from("pim_duplicate_candidates")
    .update({
      status: decision,
      reviewed_by: session.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", candidateId)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await recordAuditLog(supabase, {
    brandId: cand.brand_id,
    action: `pim.duplicate_${decision}`,
    entityType: "pim_duplicate_candidate",
    entityId: candidateId,
  });

  return NextResponse.json({ duplicate: updated });
}
