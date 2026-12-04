import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("audit.read");
  if (errorResponse || !supabase) return errorResponse!;

  const sinceDay = new Date().toISOString().slice(0, 10) + "T00:00:00.000Z";

  const [{ data: configs }, { data: logs }, { data: drafts }, { count: recClicks }] =
    await Promise.all([
      supabase.from("ai_feature_configs").select("*").order("feature_key"),
      supabase
        .from("ai_usage_logs")
        .select("*")
        .gte("created_at", sinceDay)
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("ai_generated_drafts")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("discovery_events")
        .select("id", { count: "exact", head: true })
        .eq("event_type", "search_result_click"),
    ]);

  const usageRows = logs ?? [];
  const totalRequestsToday = usageRows.length;
  const cachedHitsToday = usageRows.filter((u) => u.cached).length;
  const totalTokensToday = usageRows.reduce(
    (sum, u) => sum + (u.prompt_tokens ?? 0) + (u.completion_tokens ?? 0),
    0
  );
  const totalCostCentsToday = Number(
    (
      usageRows.reduce((sum, u) => sum + (u.estimated_cost_micros ?? 0), 0) / 10000
    ).toFixed(4)
  );
  const recentErrors = usageRows.filter((u) => u.status !== "success").slice(0, 20);

  return NextResponse.json({
    configs: configs ?? [],
    summary: {
      totalRequestsToday,
      cachedHitsToday,
      totalTokensToday,
      totalCostCentsToday,
      recommendationClicks: recClicks ?? 0,
      pendingDraftsCount: (drafts ?? []).filter((d) => d.review_status === "pending_review").length,
    },
    recentErrors,
    drafts: drafts ?? [],
  });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission("content.manage");
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const target = String(body.target ?? "feature");

  if (target === "feature") {
    const featureKey = String(body.featureKey ?? "");
    if (!featureKey) {
      return NextResponse.json({ error: "featureKey is required." }, { status: 400 });
    }

    const updates: Record<string, unknown> = { updated_by: session.userId };
    if (typeof body.isEnabled === "boolean") updates.is_enabled = body.isEnabled;
    if (typeof body.systemPrompt === "string") updates.system_prompt = body.systemPrompt.trim();
    if (body.dailyRequestLimit !== undefined) {
      updates.daily_request_limit = Math.max(0, Number(body.dailyRequestLimit) || 0);
    }
    if (body.dailyCostLimitCents !== undefined) {
      updates.daily_cost_limit_cents = Math.max(0, Number(body.dailyCostLimitCents) || 0);
    }

    const { data: updated, error } = await supabase
      .from("ai_feature_configs")
      .update(updates)
      .eq("feature_key", featureKey)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: "ai_feature_config.update",
      entityType: "ai_feature_config",
      entityId: featureKey,
      newValue: updates,
    });

    return NextResponse.json({ config: updated });
  }

  if (target === "draft") {
    const draftId = String(body.draftId ?? "");
    const decision = String(body.decision ?? "");
    if (!draftId || !["approved", "rejected"].includes(decision)) {
      return NextResponse.json({ error: "Valid draftId and decision required." }, { status: 400 });
    }

    const { data: updated, error } = await supabase
      .from("ai_generated_drafts")
      .update({
        review_status: decision,
        reviewed_by: session.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", draftId)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: `ai_draft.${decision}`,
      entityType: "ai_generated_draft",
      entityId: draftId,
    });

    return NextResponse.json({ draft: updated });
  }

  return NextResponse.json({ error: "Unsupported AI admin target." }, { status: 400 });
}
