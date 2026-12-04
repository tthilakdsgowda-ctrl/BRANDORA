import { NextResponse } from "next/server";
import { dispatchNotification } from "@/lib/brand/serverHelpers";
import {
  checkAdminRateLimit,
  requireAdminPermission,
  writeAdminAuditLog,
  type AdminPermission,
} from "@/lib/admin/rbac";

const ENTITY_PERMISSION: Record<string, AdminPermission> = {
  brand: "brands.moderate",
  verification: "verifications.moderate",
  product: "products.moderate",
  campaign: "ads.moderate",
  advertisement: "ads.moderate",
};

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const entityType = String(body.entityType ?? "");
  const id = String(body.id ?? "");
  const decision = String(body.decision ?? "");
  const reason = typeof body.reason === "string" ? body.reason.trim() : null;

  const perm = ENTITY_PERMISSION[entityType];
  if (!perm) {
    return NextResponse.json({ error: "Unsupported entityType." }, { status: 400 });
  }

  const { errorResponse, session, supabase } = await requireAdminPermission(perm);
  if (errorResponse || !session || !supabase) return errorResponse!;

  const limitCheck = checkAdminRateLimit(session.userId, "admin_approvals", 90);
  if (!limitCheck.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again shortly." },
      { status: 429 }
    );
  }

  if (!id || !decision) {
    return NextResponse.json(
      { error: "Valid id and decision are required." },
      { status: 400 }
    );
  }

  const sensitiveAction = ["rejected", "suspended", "paused"].includes(decision);
  if (sensitiveAction && (!reason || reason.length < 3)) {
    return NextResponse.json(
      { error: `A descriptive reason (min 3 chars) is required when setting ${decision}.` },
      { status: 400 }
    );
  }

  if (entityType === "brand") {
    if (!["under_review", "approved", "rejected", "suspended"].includes(decision)) {
      return NextResponse.json(
        { error: "Invalid brand review decision." },
        { status: 400 }
      );
    }

    const { data: before } = await supabase
      .from("brands")
      .select("id, approval_status, is_verified, owner_id, name")
      .eq("id", id)
      .single();
    if (!before) {
      return NextResponse.json({ error: "Brand not found." }, { status: 404 });
    }

    const updates: Record<string, unknown> = { approval_status: decision };
    if (decision !== "approved") updates.is_verified = false;

    const { data, error } = await supabase
      .from("brands")
      .update(updates)
      .eq("id", id)
      .select()
      .single();
    if (error || !data) {
      return NextResponse.json(
        { error: error?.message ?? "Brand update failed." },
        { status: 400 }
      );
    }

    await writeAdminAuditLog({
      actorId: session.userId,
      brandId: data.id,
      action: `brand.${decision}`,
      entityType: "brand",
      entityId: data.id,
      previousValue: {
        approval_status: before.approval_status,
        is_verified: before.is_verified,
      },
      newValue: {
        approval_status: data.approval_status,
        is_verified: data.is_verified,
      },
      reason,
    });

    await dispatchNotification({
      userId: data.owner_id,
      type: "brand_registration",
      title: `Brand "${data.name}" status: ${decision.replace("_", " ")}`,
      message: reason || `Administrator set your brand status to ${decision}.`,
    });

    return NextResponse.json({ updated: data });
  }

  if (entityType === "campaign") {
    if (!["under_review", "approved", "rejected", "paused"].includes(decision)) {
      return NextResponse.json(
        { error: "Campaign decision must be under_review, approved, rejected, or paused." },
        { status: 400 }
      );
    }

    const { data: camp } = await supabase
      .from("campaigns")
      .select("id, brand_id, advertiser_id, name, payment_status, campaign_status, approval_status, start_date")
      .eq("id", id)
      .single();

    if (!camp) {
      return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    }

    const isPaid = camp.payment_status === "confirmed";
    const isFutureStart =
      camp.start_date && new Date(camp.start_date).getTime() > Date.now();
    const nextCampaignStatus =
      decision === "approved"
        ? isPaid
          ? isFutureStart
            ? "scheduled"
            : "active"
          : "approved"
        : decision === "under_review"
        ? "under_review"
        : decision === "paused"
        ? "paused"
        : "rejected";

    const nextApprovalStatus = decision === "paused" ? undefined : decision;

    const campUpdates: Record<string, unknown> = {
      campaign_status: nextCampaignStatus,
      rejection_reason: decision === "rejected" ? reason : null,
    };
    if (nextApprovalStatus) {
      campUpdates.approval_status = nextApprovalStatus;
    }

    const { data: updatedCamp, error: upErr } = await supabase
      .from("campaigns")
      .update(campUpdates)
      .eq("id", id)
      .select()
      .single();

    if (upErr || !updatedCamp) {
      return NextResponse.json(
        { error: upErr?.message ?? "Campaign moderation failed." },
        { status: 400 }
      );
    }

    const adUpdates: Record<string, unknown> = { is_paused: decision === "paused" };
    if (nextApprovalStatus) adUpdates.approval_status = nextApprovalStatus;
    await supabase.from("advertisements").update(adUpdates).eq("campaign_id", id);

    await writeAdminAuditLog({
      actorId: session.userId,
      brandId: camp.brand_id,
      action: `campaign.${decision}`,
      entityType: "campaign",
      entityId: camp.id,
      previousValue: {
        campaign_status: camp.campaign_status,
        approval_status: camp.approval_status,
      },
      newValue: {
        campaign_status: nextCampaignStatus,
        approval_status: nextApprovalStatus ?? camp.approval_status,
      },
      reason,
    });

    await dispatchNotification({
      userId: camp.advertiser_id,
      type: "advertising_approval",
      title: `Campaign "${camp.name}" ${decision.replace("_", " ")}`,
      message:
        decision === "approved"
          ? isPaid
            ? "Approved and paid — your SPONSORED campaign is now active."
            : "Approved by moderation. Complete payment checkout to activate delivery."
          : reason || `Campaign status updated to ${nextCampaignStatus}.`,
      linkUrl: "/dashboard/advertising",
    });

    return NextResponse.json({ updated: updatedCamp });
  }

  if (entityType === "verification") {
    if (!["approved", "rejected"].includes(decision)) {
      return NextResponse.json(
        { error: "Verification decision must be approved or rejected." },
        { status: 400 }
      );
    }

    const { data: beforeReq } = await supabase
      .from("brand_verification_requests")
      .select("id, status, brand_id")
      .eq("id", id)
      .single();

    const { data: reqRow, error: reqErr } = await supabase
      .from("brand_verification_requests")
      .update({
        status: decision,
        reviewed_by: session.userId,
        reviewed_at: new Date().toISOString(),
        rejection_reason: decision === "rejected" ? reason : null,
      })
      .eq("id", id)
      .select("*, brands(id, name, owner_id, approval_status)")
      .single();

    if (reqErr || !reqRow) {
      return NextResponse.json(
        { error: reqErr?.message ?? "Verification request not found." },
        { status: 400 }
      );
    }

    const brandRel = (
      reqRow as unknown as {
        brands?: { id: string; name: string; owner_id: string; approval_status: string };
      }
    ).brands;

    if (decision === "approved") {
      if (brandRel?.approval_status !== "approved") {
        return NextResponse.json(
          { error: "Cannot verify an unapproved brand. Approve the brand first." },
          { status: 409 }
        );
      }
      const verifiedAt = new Date();
      const expiresAt = new Date(verifiedAt.getTime() + 365 * 24 * 60 * 60 * 1000);
      await supabase
        .from("brands")
        .update({
          is_verified: true,
          verified_at: verifiedAt.toISOString(),
          verification_expires_at: expiresAt.toISOString(),
          re_review_required: false,
        })
        .eq("id", reqRow.brand_id);
    }

    await writeAdminAuditLog({
      actorId: session.userId,
      brandId: reqRow.brand_id,
      action: `verification.${decision}`,
      entityType: "brand_verification_request",
      entityId: reqRow.id,
      previousValue: { status: beforeReq?.status ?? "pending" },
      newValue: { status: decision },
      reason,
    });

    if (brandRel?.owner_id) {
      await dispatchNotification({
        userId: brandRel.owner_id,
        type: "verification_decision",
        title: `Verification ${decision} for "${brandRel.name}"`,
        message:
          decision === "approved"
            ? "Your brand now displays the verified badge."
            : reason || "Verification was not approved at this time.",
      });
    }

    return NextResponse.json({ updated: reqRow });
  }

  if (entityType === "product") {
    const nextStatus = decision === "approved" ? "published" : "rejected";
    const { data: beforeProd } = await supabase
      .from("products")
      .select("id, listing_status, brand_id, title")
      .eq("id", id)
      .single();

    const { data, error } = await supabase
      .from("products")
      .update({ listing_status: nextStatus })
      .eq("id", id)
      .select("*, brands(id, owner_id)")
      .single();
    if (error || !data) {
      return NextResponse.json(
        { error: error?.message ?? "Product update failed." },
        { status: 400 }
      );
    }

    const ownerId = (data as unknown as { brands?: { owner_id?: string } }).brands?.owner_id;
    await writeAdminAuditLog({
      actorId: session.userId,
      brandId: data.brand_id,
      action: `product.${nextStatus}`,
      entityType: "product",
      entityId: data.id,
      previousValue: { listing_status: beforeProd?.listing_status },
      newValue: { listing_status: nextStatus },
      reason,
    });
    if (ownerId) {
      await dispatchNotification({
        userId: ownerId,
        type: "product_moderation",
        title: `Product "${data.title}" ${nextStatus}`,
        message: reason || `Moderation decision: ${nextStatus}.`,
      });
    }

    return NextResponse.json({ updated: data });
  }

  // Advertisement moderation
  const { data: ad, error } = await supabase
    .from("advertisements")
    .update({
      approval_status: decision === "paused" ? undefined : decision,
      is_paused: decision === "paused",
    })
    .eq("id", id)
    .select("*, brands(id, owner_id), campaigns(id, payment_status)")
    .single();
  if (error || !ad) {
    return NextResponse.json(
      { error: error?.message ?? "Advertisement not found." },
      { status: 400 }
    );
  }

  const campRel = (ad as unknown as { campaigns?: { payment_status?: string } }).campaigns;
  const isPaid = campRel?.payment_status === "confirmed";
  const nextCampStatus =
    decision === "approved"
      ? isPaid
        ? "active"
        : "approved"
      : decision === "paused"
      ? "paused"
      : decision === "under_review"
      ? "under_review"
      : "rejected";

  await supabase
    .from("campaigns")
    .update({
      approval_status: decision === "paused" ? undefined : decision,
      campaign_status: nextCampStatus,
      rejection_reason: decision === "rejected" ? reason : null,
    })
    .eq("id", ad.campaign_id);

  const ownerId = (ad as unknown as { brands?: { owner_id?: string } }).brands?.owner_id;
  await writeAdminAuditLog({
    actorId: session.userId,
    brandId: ad.brand_id,
    action: `advertisement.${decision}`,
    entityType: "advertisement",
    entityId: ad.id,
    newValue: { approval_status: decision, campaign_status: nextCampStatus },
    reason,
  });
  if (ownerId) {
    await dispatchNotification({
      userId: ownerId,
      type: "advertising_approval",
      title: `Advertisement "${ad.headline}" ${decision.replace("_", " ")}`,
      message:
        decision === "approved" && !isPaid
          ? "Approved by moderation. Complete payment to activate this placement."
          : reason || `Placement ${ad.placement} is now ${nextCampStatus}.`,
    });
  }

  return NextResponse.json({ updated: ad });
}
