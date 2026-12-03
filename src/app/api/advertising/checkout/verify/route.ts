import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  isStripeConfigured,
  retrieveStripeCheckoutSession,
} from "@/lib/payments/stripe";
import { dispatchNotification } from "@/lib/brand/serverHelpers";

/**
 * Server-side Checkout Session verification after redirect from Stripe.
 * Queries Stripe API directly; NEVER trusts browser query parameters alone.
 */
export async function GET(request: Request) {
  const { errorResponse, session } = await requireRole([
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  if (!isStripeConfigured()) {
    return NextResponse.json(
      { error: "Stripe is not configured." },
      { status: 503 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get("session_id")?.trim();
  if (!sessionId) {
    return NextResponse.json(
      { error: "session_id query parameter is required." },
      { status: 400 }
    );
  }

  try {
    const stripeSession = await retrieveStripeCheckoutSession(sessionId);
    const campaignId = stripeSession.metadata?.campaignId;
    const paymentId = stripeSession.metadata?.paymentId;

    if (!campaignId || !paymentId) {
      return NextResponse.json(
        { error: "Checkout session missing BRANDORA campaign metadata." },
        { status: 400 }
      );
    }

    const { data: campaign } = await admin
      .from("campaigns")
      .select("id, advertiser_id, brand_id, name, approval_status, campaign_status, payment_status")
      .eq("id", campaignId)
      .single();

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    }
    if (campaign.advertiser_id !== session.userId && session.role !== "admin") {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    if (stripeSession.payment_status === "paid") {
      await admin
        .from("payments")
        .update({
          status: "succeeded",
          paid_at: new Date().toISOString(),
          provider_payment_intent_id: stripeSession.payment_intent,
        })
        .eq("id", paymentId);

      // Only transition to 'active' if admin ALREADY approved; otherwise move to 'under_review'
      const nextCampaignStatus =
        campaign.approval_status === "approved" ? "active" : "under_review";

      await admin
        .from("campaigns")
        .update({
          payment_status: "confirmed",
          campaign_status: nextCampaignStatus,
        })
        .eq("id", campaign.id);

      await dispatchNotification({
        userId: campaign.advertiser_id,
        type: "advertising_approval",
        title: `Payment confirmed for "${campaign.name}"`,
        message:
          nextCampaignStatus === "active"
            ? "Your paid campaign is now active and serving SPONSORED placements."
            : "Payment received. Your campaign is now Under Review by BRANDORA moderators.",
        linkUrl: "/dashboard/advertising",
      });

      return NextResponse.json({
        verified: true,
        paymentStatus: "confirmed",
        campaignStatus: nextCampaignStatus,
      });
    }

    return NextResponse.json({
      verified: false,
      stripePaymentStatus: stripeSession.payment_status,
      campaignStatus: campaign.campaign_status,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to verify Stripe session.",
      },
      { status: 400 }
    );
  }
}
