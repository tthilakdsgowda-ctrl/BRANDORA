import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";
import { checkPublicRateLimit, validateSafeExternalUrl } from "@/lib/security/trust";
import { isValidEmail } from "@/lib/validation/schemas";
import { PARTNERSHIP_TYPES } from "@/lib/growth/core";

const VALID_TYPES = new Set<string>(PARTNERSHIP_TYPES.map((p) => p.value));

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!checkPublicRateLimit(`partnership:${ip}`, 6, 15 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many partnership submissions. Please try again later." },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const businessName = String(body.businessName ?? "").trim();
  const website = String(body.website ?? "").trim();
  const contactPerson = String(body.contactPerson ?? "").trim();
  const businessEmail = String(body.businessEmail ?? "").trim().toLowerCase();
  const country = String(body.country ?? "").trim();
  const partnershipType = String(body.partnershipType ?? "").trim();
  const proposal = String(body.proposal ?? "").trim();

  if (businessName.length < 2 || contactPerson.length < 2 || country.length < 2) {
    return NextResponse.json(
      { error: "Business name, contact person, and country are required." },
      { status: 400 }
    );
  }
  if (!isValidEmail(businessEmail)) {
    return NextResponse.json(
      { error: "A valid business email address is required." },
      { status: 400 }
    );
  }
  const urlCheck = validateSafeExternalUrl(website);
  if (!urlCheck.safe) {
    return NextResponse.json(
      { error: urlCheck.reason ?? "Invalid official website URL." },
      { status: 400 }
    );
  }
  if (!VALID_TYPES.has(partnershipType)) {
    return NextResponse.json(
      { error: "Unsupported partnership type." },
      { status: 400 }
    );
  }
  if (proposal.length < 20) {
    return NextResponse.json(
      { error: "Please provide at least 20 characters in your partnership proposal." },
      { status: 400 }
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { data: application, error } = await supabase
    .from("partnership_applications")
    .insert({
      business_name: businessName,
      website,
      contact_person: contactPerson,
      business_email: businessEmail,
      country,
      partnership_type: partnershipType,
      proposal,
      status: "submitted",
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // Record templated partnership confirmation dispatch if admin service role is available
  const admin = createSupabaseAdminClient();
  if (admin && application) {
    await admin.from("email_dispatches").insert({
      template_key: "partnership_notification",
      recipient_email: businessEmail,
      category: "transactional",
      status: "queued",
      metadata: {
        applicationId: application.id,
        businessName,
        partnershipType,
      },
    });
  }

  return NextResponse.json({ application }, { status: 201 });
}

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("brands.moderate");
  if (errorResponse || !supabase) return errorResponse!;

  const { data, error } = await supabase
    .from("partnership_applications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ applications: data ?? [] });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission("brands.moderate");
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const id = String(body.id ?? "");
  const status = String(body.status ?? "");
  const adminNotes = String(body.adminNotes ?? "").trim();

  if (!id || !["under_review", "approved", "declined"].includes(status)) {
    return NextResponse.json(
      { error: "Valid application id and target status are required." },
      { status: 400 }
    );
  }

  const { data: updated, error } = await supabase
    .from("partnership_applications")
    .update({
      status,
      admin_notes: adminNotes || null,
      reviewed_by: session.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAdminAuditLog({
    actorId: session.userId,
    action: `partnership.${status}`,
    entityType: "partnership_application",
    entityId: id,
    newValue: { status },
    reason: adminNotes || undefined,
  });

  if (updated?.business_email) {
    await supabase.from("email_dispatches").insert({
      template_key: "partnership_notification",
      recipient_email: updated.business_email,
      category: "transactional",
      status: "queued",
      metadata: { applicationId: id, status },
      triggered_by: session.userId,
    });
  }

  return NextResponse.json({ application: updated });
}
