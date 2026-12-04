import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { requireAdvertiserAccess } from "@/lib/advertising/auth";
import {
  isStripeConfigured,
  retrieveStripeCheckoutSession,
} from "@/lib/payments/stripe";
import { fulfillConfirmedPayment } from "@/lib/payments/providerRouter";

/**
 * Server-side Checkout Session verification after redirect from Stripe.
 * Queries Stripe API directly; NEVER trusts browser query parameters alone.
 */
export async function GET(request: Request) {
  const { errorResponse, context } = await requireAdvertiserAccess();
  if (errorResponse || !context) return errorResponse!;
  const { session } = context;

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
      .select("id, advertiser_id, brand_id, name, approval_status, campaign_status, payment_status, start_date")
      .eq("id", campaignId)
      .single();

    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    }
    if (campaign.advertiser_id !== session.userId && session.role !== "admin") {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    if (stripeSession.payment_status === "paid") {
      await fulfillConfirmedPayment(admin, {
        paymentId,
        providerPaymentIntentId: stripeSession.payment_intent,
      });

      const isFutureStart =
        campaign.start_date && new Date(campaign.start_date).getTime() > Date.now();
      const nextCampaignStatus =
        campaign.approval_status === "approved"
          ? isFutureStart
            ? "scheduled"
            : "active"
          : "under_review";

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
