import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { isValidEmail } from "@/lib/validation/schemas";
import { validateSafeExternalUrl } from "@/lib/security/trust";
import {
  checkAdminRateLimit,
  requireAdminPermission,
  writeAdminAuditLog,
} from "@/lib/admin/rbac";

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("brands.moderate");
  if (errorResponse || !supabase) return errorResponse!;

  const { data, error } = await supabase
    .from("ip_complaints")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ complaints: data ?? [] });
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const ipKey =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  const rl = checkAdminRateLimit(ipKey, "ip_complaint", 10);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many submissions. Please retry shortly." },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const complainantName = String(body.complainantName ?? "").trim();
  const complainantEmail = String(body.complainantEmail ?? "").trim();
  const organization = String(body.organization ?? "").trim();
  const complaintType = String(body.complaintType ?? "");
  const affectedUrl = String(body.affectedUrl ?? "").trim();
  const affectedEntityType = String(body.affectedEntityType ?? "brand");
  const ownershipClaim = String(body.ownershipClaim ?? "").trim();
  const evidenceDescription = String(body.evidenceDescription ?? "").trim();
  const evidenceUrl =
    typeof body.evidenceUrl === "string" && body.evidenceUrl.trim()
      ? body.evidenceUrl.trim()
      : null;
  const contactPhone =
    typeof body.contactPhone === "string" && body.contactPhone.trim()
      ? body.contactPhone.trim()
      : null;

  if (complainantName.length < 2 || !isValidEmail(complainantEmail)) {
    return NextResponse.json(
      { error: "Valid complainantName and complainantEmail are required." },
      { status: 400 }
    );
  }
  if (!["copyright", "trademark", "brand_impersonation"].includes(complaintType)) {
    return NextResponse.json(
      { error: "complaintType must be copyright, trademark, or brand_impersonation." },
      { status: 400 }
    );
  }
  if (!validateSafeExternalUrl(affectedUrl).safe) {
    return NextResponse.json(
      { error: "Valid affectedUrl (https://...) is required." },
      { status: 400 }
    );
  }
  if (evidenceUrl && !validateSafeExternalUrl(evidenceUrl).safe) {
    return NextResponse.json(
      { error: "evidenceUrl must be a valid public HTTP/HTTPS URL." },
      { status: 400 }
    );
  }
  if (ownershipClaim.length < 5 || evidenceDescription.length < 10) {
    return NextResponse.json(
      { error: "Provide detailed ownershipClaim (min 5 chars) and evidenceDescription (min 10 chars)." },
      { status: 400 }
    );
  }

  const writer = createSupabaseAdminClient() ?? supabase;
  const { data, error } = await writer
    .from("ip_complaints")
    .insert({
      complainant_name: complainantName,
      complainant_email: complainantEmail,
      organization,
      complaint_type: complaintType,
      affected_url: affectedUrl,
      affected_entity_type: ["brand", "product", "advertisement", "other"].includes(affectedEntityType)
        ? affectedEntityType
        : "brand",
      ownership_claim: ownershipClaim,
      evidence_description: evidenceDescription,
      evidence_url: evidenceUrl,
      contact_phone: contactPhone,
      status: "submitted",
    })
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to submit complaint." },
      { status: 400 }
    );
  }

  return NextResponse.json({ complaint: data }, { status: 201 });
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

  const complaintId = String(body.complaintId ?? "").trim();
  const status = String(body.status ?? "");
  const resolutionNote = String(body.resolutionNote ?? "").trim();

  if (
    !complaintId ||
    !["under_review", "action_taken", "dismissed"].includes(status) ||
    resolutionNote.length < 3
  ) {
    return NextResponse.json(
      { error: "complaintId, valid status, and resolutionNote (min 3 chars) are required." },
      { status: 400 }
    );
  }

  const { data: before } = await supabase
    .from("ip_complaints")
    .select("id, status")
    .eq("id", complaintId)
    .single();

  if (!before) {
    return NextResponse.json({ error: "Complaint not found." }, { status: 404 });
  }

  const { data: updated, error } = await supabase
    .from("ip_complaints")
    .update({
      status,
      resolution_note: resolutionNote,
      reviewed_by: session.userId,
      resolved_at:
        status === "action_taken" || status === "dismissed"
          ? new Date().toISOString()
          : null,
    })
    .eq("id", complaintId)
    .select()
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to update complaint." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: `ip_complaint.${status}`,
    entityType: "ip_complaint",
    entityId: complaintId,
    previousValue: { status: before.status },
    newValue: { status },
    reason: resolutionNote,
  });

  return NextResponse.json({ complaint: updated });
}
