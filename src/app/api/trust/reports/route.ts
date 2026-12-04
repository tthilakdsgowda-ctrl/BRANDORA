import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSessionContext, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  checkAdminRateLimit,
  requireAdminPermission,
  writeAdminAuditLog,
} from "@/lib/admin/rbac";

const REPORT_TYPES = new Set([
  "customer",
  "brand",
  "product",
  "advertisement",
  "impersonation",
]);

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("ads.moderate");
  if (errorResponse || !supabase) return errorResponse!;

  const { data, error } = await supabase
    .from("moderation_reports")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ reports: data ?? [] });
}

export async function POST(request: Request) {
  const { configured, session } = await getSessionContext();
  if (!configured) return supabaseNotConfiguredResponse();
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required to submit a report." },
      { status: 401 }
    );
  }

  const rl = checkAdminRateLimit(session.userId, "submit_report", 15);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Report rate limit exceeded." }, { status: 429 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const targetType = String(body.targetType ?? "");
  const targetId = String(body.targetId ?? "").trim();
  const reason = String(body.reason ?? "").trim();
  const details = String(body.details ?? "").trim();

  if (!REPORT_TYPES.has(targetType) || !targetId || reason.length < 3) {
    return NextResponse.json(
      { error: "Valid targetType, targetId, and reason (min 3 chars) are required." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("moderation_reports")
    .insert({
      reporter_id: session.userId,
      target_type: targetType,
      target_id: targetId,
      reason,
      details,
      status: "open",
    })
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to submit report." },
      { status: 400 }
    );
  }

  return NextResponse.json({ report: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "ads.moderate"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const reportId = String(body.reportId ?? "").trim();
  const status = String(body.status ?? "");
  const resolutionNote = String(body.resolutionNote ?? "").trim();
  const suspendAdCampaign = body.suspendAdCampaign === true;

  if (
    !reportId ||
    !["under_review", "resolved", "dismissed"].includes(status) ||
    resolutionNote.length < 3
  ) {
    return NextResponse.json(
      { error: "reportId, valid status, and resolutionNote (min 3 chars) required." },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient() ?? supabase;
  const { data: reportRow } = await admin
    .from("moderation_reports")
    .update({
      status,
      resolution_note: resolutionNote,
      resolved_by: session.userId,
      resolved_at: new Date().toISOString(),
    })
    .eq("id", reportId)
    .select()
    .single();

  if (!reportRow) {
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  }

  if (suspendAdCampaign && reportRow.target_type === "advertisement") {
    await admin
      .from("campaigns")
      .update({ campaign_status: "paused" })
      .eq("id", reportRow.target_id);
    await admin
      .from("advertisements")
      .update({ is_paused: true })
      .eq("campaign_id", reportRow.target_id);
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: `moderation_report.${status}`,
    entityType: "moderation_report",
    entityId: reportId,
    newValue: { status, suspendAdCampaign },
    reason: resolutionNote,
  });

  return NextResponse.json({ report: reportRow });
}
