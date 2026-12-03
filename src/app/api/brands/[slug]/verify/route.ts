import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { isValidHttpUrl } from "@/lib/validation/schemas";
import { dispatchNotification, recordAuditLog } from "@/lib/brand/serverHelpers";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { errorResponse, session } = await requireRole([
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { slug } = await params;

  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id, name")
    .eq("slug", slug)
    .single();

  if (
    !brand ||
    (brand.owner_id !== session.userId && session.role !== "admin")
  ) {
    return NextResponse.json(
      { error: "Brand not found or unauthorized." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const regNo = String(body.businessRegistrationNumber ?? "").trim();
  const domain = String(body.officialDomain ?? "").trim();
  const notes = String(body.notes ?? "").trim();
  const evidencePath =
    typeof body.evidencePath === "string" ? body.evidencePath : null;
  const evidenceUrl =
    typeof body.evidenceUrl === "string" ? body.evidenceUrl : null;

  if (regNo.length < 2) {
    return NextResponse.json(
      { error: "Business registration number is required." },
      { status: 400 }
    );
  }
  if (!isValidHttpUrl(domain)) {
    return NextResponse.json(
      { error: "Valid official domain URL (https://...) is required." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("brand_verification_requests")
    .insert({
      brand_id: brand.id,
      requested_by: session.userId,
      business_registration_number: regNo,
      official_domain: domain,
      notes,
      evidence_path: evidencePath,
      evidence_url: evidenceUrl,
      status: "pending",
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog(supabase, {
    brandId: brand.id,
    action: "verification.submitted",
    entityType: "brand_verification_request",
    entityId: data.id,
  });

  await dispatchNotification({
    userId: session.userId,
    type: "verification_decision",
    title: `Verification request received for "${brand.name}"`,
    message:
      "Supporting documentation has been logged for administrator review.",
  });

  return NextResponse.json({ verificationRequest: data }, { status: 201 });
}
