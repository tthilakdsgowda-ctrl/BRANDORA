import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";
import { scanLiveFraudSignals } from "@/lib/security/trust";

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("audit.read");
  if (errorResponse || !supabase) return errorResponse!;

  const [
    liveSignals,
    { data: alerts },
    { data: incidents },
    { data: loginEvents },
    { data: expiringBrands },
  ] = await Promise.all([
    scanLiveFraudSignals(supabase),
    supabase
      .from("fraud_alerts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("security_incidents")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("security_login_events")
      .select("id, user_id, is_suspicious, created_at, profiles(email, role)")
      .eq("is_suspicious", true)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("brands")
      .select("id, name, slug, verification_expires_at, re_review_required")
      .eq("is_verified", true)
      .not("verification_expires_at", "is", null)
      .order("verification_expires_at", { ascending: true })
      .limit(20),
  ]);

  return NextResponse.json({
    liveSignals,
    fraudAlerts: alerts ?? [],
    incidents: incidents ?? [],
    suspiciousLogins: loginEvents ?? [],
    expiringVerifications: expiringBrands ?? [],
    retentionAndBackups: {
      analyticsFingerprintSalt: "Daily rotating SHA-256 hash (no raw IP storage)",
      auditLogRetention: "Immutable append-only governance audit trail",
      databaseBackups:
        "Configure Supabase Point-in-Time Recovery (PITR) & daily encrypted snapshots before production launch.",
    },
  });
}

export async function POST(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "content.manage"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const title = String(body.title ?? "").trim();
  const category = String(body.category ?? "other");
  const severity = String(body.severity ?? "medium");
  const description = String(body.description ?? "").trim();

  if (
    title.length < 3 ||
    !description ||
    !["low", "medium", "high", "critical"].includes(severity)
  ) {
    return NextResponse.json(
      { error: "title (min 3 chars), valid severity, and description are required." },
      { status: 400 }
    );
  }

  const { data: incident, error } = await supabase
    .from("security_incidents")
    .insert({
      title,
      category,
      severity,
      status: "open",
      description,
      reported_by: session.userId,
    })
    .select()
    .single();

  if (error || !incident) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to log security incident." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "security_incident.created",
    entityType: "security_incident",
    entityId: incident.id,
    newValue: { title, severity, category },
  });

  return NextResponse.json({ incident }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "content.manage"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const target = String(body.target ?? "incident");
  const id = String(body.id ?? "").trim();
  const status = String(body.status ?? "");
  const note = String(body.note ?? "").trim();

  if (!id || !status) {
    return NextResponse.json(
      { error: "id and status are required." },
      { status: 400 }
    );
  }

  if (target === "fraud_alert") {
    const { data, error } = await supabase
      .from("fraud_alerts")
      .update({
        status,
        reviewed_by: session.userId,
        resolution_note: note,
      })
      .eq("id", id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: `fraud_alert.${status}`,
      entityType: "fraud_alert",
      entityId: id,
      reason: note,
    });
    return NextResponse.json({ fraudAlert: data });
  }

  const { data: before } = await supabase
    .from("security_incidents")
    .select("status")
    .eq("id", id)
    .single();

  const { data: updated, error } = await supabase
    .from("security_incidents")
    .update({
      status,
      investigation_notes: note || undefined,
      resolution_summary:
        status === "resolved" || status === "closed" ? note : undefined,
      resolved_at:
        status === "resolved" || status === "closed"
          ? new Date().toISOString()
          : null,
    })
    .eq("id", id)
    .select()
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to update incident." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: `security_incident.${status}`,
    entityType: "security_incident",
    entityId: id,
    previousValue: { status: before?.status },
    newValue: { status },
    reason: note || null,
  });

  return NextResponse.json({ incident: updated });
}
