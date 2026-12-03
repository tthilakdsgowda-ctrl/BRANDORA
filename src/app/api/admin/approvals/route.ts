import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { dispatchNotification, recordAuditLog } from "@/lib/brand/serverHelpers";

export async function POST(request: Request) {
  const { errorResponse, session } = await requireRole(["admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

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

  if (!id || !decision) {
    return NextResponse.json(
      { error: "Valid id and decision are required." },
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

    await recordAuditLog(supabase, {
      brandId: data.id,
      action: `brand.${decision}`,
      entityType: "brand",
      entityId: data.id,
      metadata: { reason },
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
      .select("id, brand_id, advertiser_id, name, payment_status")
      .eq("id", id)
      .single();

    if (!camp) {
      return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    }

    if (decision === "rejected" && !reason) {
      return NextResponse.json(
        { error: "A policy rejection reason is required when rejecting a campaign." },
        { status: 400 }
      );
    }

    const isPaid = camp.payment_status === "confirmed";
    const nextCampaignStatus =
      decision === "approved"
        ? isPaid
          ? "active"
          : "approved"
        : decision === "under_review"
        ? "under_review"
        : decision === "paused"
        ? "paused"
        : "rejected";

    const nextApprovalStatus =
      decision === "paused" ? undefined : decision;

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

    const adUpdates: Record<string, unknown> = {
      is_paused: decision === "paused",
    };
    if (nextApprovalStatus) {
      adUpdates.approval_status = nextApprovalStatus;
    }
    await supabase
      .from("advertisements")
      .update(adUpdates)
      .eq("campaign_id", id);

    await recordAuditLog(supabase, {
      brandId: camp.brand_id,
      action: `campaign.${decision}`,
      entityType: "campaign",
      entityId: camp.id,
      metadata: { reason, isPaid, nextCampaignStatus },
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

  if (!["under_review", "approved", "rejected", "paused"].includes(decision)) {
    return NextResponse.json(
      { error: "Invalid moderation decision." },
      { status: 400 }
    );
  }

  if (entityType === "verification") {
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
      await supabase
        .from("brands")
        .update({ is_verified: true })
        .eq("id", reqRow.brand_id);
    }

    await recordAuditLog(supabase, {
      brandId: reqRow.brand_id,
      action: `verification.${decision}`,
      entityType: "brand_verification_request",
      entityId: reqRow.id,
      metadata: { reason },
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
    await recordAuditLog(supabase, {
      brandId: data.brand_id,
      action: `product.${nextStatus}`,
      entityType: "product",
      entityId: data.id,
    });
    if (ownerId) {
      await dispatchNotification({
        userId: ownerId,
        type: "product_moderation",
        title: `Product "${data.title}" ${nextStatus}`,
        message: `Moderation decision: ${nextStatus}.`,
      });
    }

    return NextResponse.json({ updated: data });
  }

  if (entityType === "advertisement") {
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
    await recordAuditLog(supabase, {
      brandId: ad.brand_id,
      action: `advertisement.${decision}`,
      entityType: "advertisement",
      entityId: ad.id,
      metadata: { reason, isPaid, nextCampStatus },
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

  return NextResponse.json({ error: "Unsupported entityType." }, { status: 400 });
}
