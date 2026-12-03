import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  isStripeWebhookConfigured,
  verifyStripeWebhookSignature,
} from "@/lib/payments/stripe";
import {
  claimWebhookEvent,
  fulfillConfirmedPayment,
  handleFailedPayment,
} from "@/lib/payments/providerRouter";

/**
 * Idempotent Stripe Webhook Receiver for both Advertising Campaigns & Subscriptions.
 * Always verifies `Stripe-Signature` via HMAC-SHA256 before mutating state.
 */
export async function POST(request: Request) {
  if (!isStripeWebhookConfigured()) {
    return NextResponse.json(
      { error: "STRIPE_WEBHOOK_SECRET is not configured." },
      { status: 503 }
    );
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!.trim();
  const signature = request.headers.get("stripe-signature");
  const rawBody = await request.text();

  if (!verifyStripeWebhookSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json(
      { error: "Invalid Stripe webhook signature." },
      { status: 400 }
    );
  }

  let event: {
    id: string;
    type: string;
    data: { object: Record<string, unknown> };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid webhook JSON." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Supabase admin client not configured." },
      { status: 503 }
    );
  }

  // Idempotency guard against duplicate webhook delivery
  const { alreadyProcessed } = await claimWebhookEvent(admin, {
    provider: "stripe",
    eventId: event.id,
    eventType: event.type,
    payload: { type: event.type },
  });
  if (alreadyProcessed) {
    return NextResponse.json({ received: true, deduplicated: true });
  }

  const obj = event.data?.object ?? {};
  const metadata = (obj.metadata as Record<string, string> | undefined) ?? {};

  if (event.type === "checkout.session.completed") {
    const paymentId = metadata.paymentId;
    const paymentIntentId =
      typeof obj.payment_intent === "string" ? obj.payment_intent : null;

    if (paymentId) {
      await fulfillConfirmedPayment(admin, {
        paymentId,
        providerPaymentIntentId: paymentIntentId,
        providerEventId: event.id,
      });
    }
  } else if (
    event.type === "checkout.session.expired" ||
    event.type === "payment_intent.payment_failed"
  ) {
    if (metadata.paymentId) {
      await handleFailedPayment(admin, {
        paymentId: metadata.paymentId,
        reason: `Stripe event: ${event.type}`,
      });
    }
  } else if (event.type === "charge.refunded") {
    const paymentIntentId =
      typeof obj.payment_intent === "string" ? obj.payment_intent : null;
    if (paymentIntentId) {
      const { data: payment } = await admin
        .from("payments")
        .select("id, campaign_id, brand_id, payment_type, amount_cents")
        .eq("provider_payment_intent_id", paymentIntentId)
        .maybeSingle();

      if (payment) {
        const refundedCents =
          typeof obj.amount_refunded === "number"
            ? obj.amount_refunded
            : payment.amount_cents;

        await admin
          .from("payments")
          .update({
            status: "refunded",
            refunded_amount_cents: refundedCents,
            refunded_at: new Date().toISOString(),
          })
          .eq("id", payment.id);

        if (payment.campaign_id) {
          await admin
            .from("campaigns")
            .update({
              payment_status: "refunded",
              campaign_status: "paused",
            })
            .eq("id", payment.campaign_id);
          await admin
            .from("advertisements")
            .update({ is_paused: true })
            .eq("campaign_id", payment.campaign_id);
        }
        if (payment.payment_type === "subscription" && payment.brand_id) {
          await admin
            .from("subscriptions")
            .update({ status: "cancelled", plan: "free", product_limit: 10 })
            .eq("last_payment_id", payment.id);
        }
      }
    }
  }

  return NextResponse.json({ received: true, type: event.type });
}
