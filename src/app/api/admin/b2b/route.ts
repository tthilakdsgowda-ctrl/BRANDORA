import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";
import { dispatchNotification } from "@/lib/brand/serverHelpers";

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("audit.read");
  if (errorResponse || !supabase) return errorResponse!;

  const [
    { data: businesses },
    { data: verifications },
    { data: opportunities },
    { data: enquiries },
    { data: reports },
  ] = await Promise.all([
    supabase
      .from("business_profiles")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("business_verification_requests")
      .select("*, business:business_profiles!business_id(company_name, slug)")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("b2b_partnership_opportunities")
      .select("*, business:business_profiles!business_id(company_name)")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("wholesale_enquiries")
      .select("id, recipient_business_id, sender_user_id, required_quantity, currency, destination_country, status, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("business_reports")
      .select("*, reported:business_profiles!reported_business_id(company_name)")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  // Monitor suspicious high-frequency enquiry senders in last 24h
  const sinceDay = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const senderCounts = new Map<string, number>();
  for (const eq of enquiries ?? []) {
    if (eq.created_at >= sinceDay) {
      senderCounts.set(eq.sender_user_id, (senderCounts.get(eq.sender_user_id) ?? 0) + 1);
    }
  }
  const suspiciousSenders = Array.from(senderCounts.entries())
    .filter(([, count]) => count >= 8)
    .map(([userId, enquiriesLast24h]) => ({ userId, enquiriesLast24h }));

  return NextResponse.json({
    businesses: businesses ?? [],
    verifications: verifications ?? [],
    opportunities: opportunities ?? [],
    enquiries: enquiries ?? [],
    reports: reports ?? [],
    suspiciousActivity: suspiciousSenders,
  });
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

  const target = String(body.target ?? "");
  const id = String(body.id ?? "");
  const reason = String(body.reason ?? "").trim();

  if (!id) return NextResponse.json({ error: "id is required." }, { status: 400 });

  if (target === "business") {
    const action = String(body.action ?? "");
    const updates: Record<string, unknown> = {};

    if (action === "approve") updates.approval_status = "approved";
    else if (action === "reject") updates.approval_status = "rejected";
    else if (action === "suspend") {
      updates.approval_status = "suspended";
      updates.is_sponsored = false;
    } else if (action === "verify") {
      updates.approval_status = "approved";
      updates.verification_status = "verified";
    } else if (action === "reject_verification") {
      updates.verification_status = "rejected";
    } else if (action === "set_tier") {
      const tier = String(body.listingTier ?? "free");
      if (!["free", "featured", "premium_supplier", "sponsored"].includes(tier)) {
        return NextResponse.json({ error: "Invalid listingTier." }, { status: 400 });
      }
      updates.listing_tier = tier;
      updates.is_sponsored = tier === "sponsored";
    } else {
      return NextResponse.json({ error: "Unsupported business action." }, { status: 400 });
    }

    const { data: updated, error } = await supabase
      .from("business_profiles")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: `b2b_business.${action}`,
      entityType: "business_profile",
      entityId: id,
      newValue: updates,
      reason: reason || undefined,
    });

    if (updated?.owner_id) {
      await dispatchNotification({
        userId: updated.owner_id,
        type: "b2b_moderation",
        title: `B2B Profile Update for "${updated.company_name}"`,
        message: reason || `Administrator action "${action}" applied to your business profile.`,
      });
    }

    return NextResponse.json({ business: updated });
  }

  if (target === "verification") {
    const status = String(body.status ?? "");
    if (!["approved", "rejected"].includes(status)) {
      return NextResponse.json({ error: "Valid verification status required." }, { status: 400 });
    }

    const { data: reqRow, error } = await supabase
      .from("business_verification_requests")
      .update({
        status,
        review_reason: reason || null,
        reviewed_by: session.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !reqRow) return NextResponse.json({ error: error?.message ?? "Not found" }, { status: 400 });

    await supabase
      .from("business_profiles")
      .update({
        approval_status: status === "approved" ? "approved" : undefined,
        verification_status: status === "approved" ? "verified" : "rejected",
      })
      .eq("id", reqRow.business_id);

    await writeAdminAuditLog({
      actorId: session.userId,
      action: `b2b_verification.${status}`,
      entityType: "business_verification_request",
      entityId: id,
      reason: reason || undefined,
    });

    return NextResponse.json({ verificationRequest: reqRow });
  }

  if (target === "opportunity") {
    const status = String(body.status ?? "");
    if (!["open", "paused", "moderated_removed"].includes(status)) {
      return NextResponse.json({ error: "Invalid opportunity status." }, { status: 400 });
    }
    const { data: updated, error } = await supabase
      .from("b2b_partnership_opportunities")
      .update({ status })
      .eq("id", id)
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: `b2b_opportunity.${status}`,
      entityType: "b2b_partnership_opportunity",
      entityId: id,
      reason: reason || undefined,
    });
    return NextResponse.json({ opportunity: updated });
  }

  if (target === "report") {
    const status = String(body.status ?? "");
    if (!["under_review", "resolved", "dismissed"].includes(status)) {
      return NextResponse.json({ error: "Invalid report status." }, { status: 400 });
    }
    const { data: updated, error } = await supabase
      .from("business_reports")
      .update({
        status,
        resolution_note: reason || null,
        reviewed_by: session.userId,
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAdminAuditLog({
      actorId: session.userId,
      action: `b2b_report.${status}`,
      entityType: "business_report",
      entityId: id,
      reason: reason || undefined,
    });
    return NextResponse.json({ report: updated });
  }

  return NextResponse.json({ error: "Unsupported B2B admin target." }, { status: 400 });
}
