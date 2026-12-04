import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("audit.read");
  if (errorResponse || !supabase) return errorResponse!;

  const staleThresholdIso = new Date(Date.now() - 30 * 86400 * 1000).toISOString();

  const [
    totalRes,
    approvedRes,
    rejectedRes,
    incompleteRes,
    outdatedRes,
    brokenRes,
    pendingJobsRes,
    errJobsRes,
    dupRes,
    feedsRes,
    qualityCfgRes,
  ] = await Promise.all([
    supabase.from("products").select("id", { count: "exact", head: true }),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("listing_status", "published"),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("listing_status", "rejected"),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .lt("quality_score", 70),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .lt("updated_at", staleThresholdIso),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("has_broken_url", true),
    supabase
      .from("pim_import_jobs")
      .select("id", { count: "exact", head: true })
      .in("status", ["queued", "preview", "processing"]),
    supabase
      .from("pim_import_jobs")
      .select("id, brand_id, file_name, error_count, status, created_at")
      .gt("error_count", 0)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("pim_duplicate_candidates")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending_review"),
    supabase
      .from("pim_feeds")
      .select("*, brands(name)")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("pim_quality_configs").select("*").limit(1).maybeSingle(),
  ]);

  return NextResponse.json({
    kpis: {
      totalProducts: totalRes.count ?? 0,
      pendingImports: pendingJobsRes.count ?? 0,
      approvedProducts: approvedRes.count ?? 0,
      rejectedProducts: rejectedRes.count ?? 0,
      duplicateCandidates: dupRes.count ?? 0,
      incompleteListings: incompleteRes.count ?? 0,
      outdatedRecords: outdatedRes.count ?? 0,
      brokenLinks: brokenRes.count ?? 0,
      importErrors: (errJobsRes.data ?? []).length,
    },
    qualityConfig: qualityCfgRes.data ?? null,
    feeds: feedsRes.data ?? [],
    importErrorsList: errJobsRes.data ?? [],
  });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission("products.moderate");
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const target = String(body.target ?? "");

  if (target === "feed") {
    const feedId = String(body.feedId ?? "");
    const approve = Boolean(body.isApprovedSource);
    const active = body.isActive !== undefined ? Boolean(body.isActive) : approve;

    const { data: updated, error } = await supabase
      .from("pim_feeds")
      .update({ is_approved_source: approve, is_active: active })
      .eq("id", feedId)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: approve ? "pim_feed.approved" : "pim_feed.disabled",
      entityType: "pim_feed",
      entityId: feedId,
    });

    return NextResponse.json({ feed: updated });
  }

  if (target === "quality_config") {
    const weights = body.weights;
    if (!weights || typeof weights !== "object") {
      return NextResponse.json({ error: "Valid weights JSON required." }, { status: 400 });
    }
    const { data: existing } = await supabase
      .from("pim_quality_configs")
      .select("id")
      .limit(1)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Quality config record missing." }, { status: 404 });
    }

    const { data: updated, error } = await supabase
      .from("pim_quality_configs")
      .update({ weights, updated_by: session.userId })
      .eq("id", existing.id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: "pim_quality_config.update",
      entityType: "pim_quality_config",
      entityId: existing.id,
      newValue: weights as Record<string, unknown>,
    });

    return NextResponse.json({ qualityConfig: updated });
  }

  return NextResponse.json({ error: "Unsupported admin PIM target." }, { status: 400 });
}
