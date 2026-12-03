import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  isRazorpayWebhookConfigured,
  verifyRazorpayWebhookSignature,
} from "@/lib/payments/razorpay";
import {
  claimWebhookEvent,
  fulfillConfirmedPayment,
  handleFailedPayment,
} from "@/lib/payments/providerRouter";

/**
 * Idempotent Razorpay Webhook Receiver for Indian Subscription & Ad Payments.
 * Verifies `X-Razorpay-Signature` HMAC-SHA256 against raw request body.
 */
export async function POST(request: Request) {
  if (!isRazorpayWebhookConfigured()) {
    return NextResponse.json(
      { error: "RAZORPAY_WEBHOOK_SECRET is not configured." },
      { status: 503 }
    );
  }

  const secret = process.env.RAZORPAY_WEBHOOK_SECRET!.trim();
  const signature = request.headers.get("x-razorpay-signature");
  const rawBody = await request.text();

  if (!verifyRazorpayWebhookSignature(rawBody, signature, secret)) {
    return NextResponse.json(
      { error: "Invalid Razorpay webhook signature." },
      { status: 400 }
    );
  }

  let body: {
    event: string;
    payload?: {
      payment?: { entity?: Record<string, unknown> };
      order?: { entity?: Record<string, unknown> };
      refund?: { entity?: Record<string, unknown> };
    };
  };
  try {
    body = JSON.parse(rawBody);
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

  const eventHeaderId =
    request.headers.get("x-razorpay-event-id") ??
    `${body.event}:${body.payload?.payment?.entity?.id ?? Date.now()}`;

  const { alreadyProcessed } = await claimWebhookEvent(admin, {
    provider: "razorpay",
    eventId: String(eventHeaderId),
    eventType: body.event,
    payload: { event: body.event },
  });

  if (alreadyProcessed) {
    return NextResponse.json({ received: true, deduplicated: true });
  }

  const paymentEntity = body.payload?.payment?.entity ?? {};
  const orderId =
    typeof paymentEntity.order_id === "string"
      ? paymentEntity.order_id
      : typeof body.payload?.order?.entity?.id === "string"
      ? body.payload.order.entity.id
      : null;
  const rzpPaymentId =
    typeof paymentEntity.id === "string" ? paymentEntity.id : null;

  if (body.event === "payment.captured" || body.event === "order.paid") {
    if (orderId) {
      const { data: tx } = await admin
        .from("payments")
        .select("id")
        .eq("provider_checkout_id", orderId)
        .maybeSingle();

      if (tx) {
        await fulfillConfirmedPayment(admin, {
          paymentId: tx.id,
          providerPaymentIntentId: rzpPaymentId,
          providerEventId: String(eventHeaderId),
        });
      }
    }
  } else if (body.event === "payment.failed") {
    if (orderId) {
      const { data: tx } = await admin
        .from("payments")
        .select("id")
        .eq("provider_checkout_id", orderId)
        .maybeSingle();
      if (tx) {
        await handleFailedPayment(admin, {
          paymentId: tx.id,
          reason:
            typeof paymentEntity.error_description === "string"
              ? paymentEntity.error_description
              : "Razorpay payment failed",
        });
      }
    }
  } else if (body.event === "refund.processed") {
    const refundEntity = body.payload?.refund?.entity ?? {};
    const targetPayId =
      typeof refundEntity.payment_id === "string"
        ? refundEntity.payment_id
        : rzpPaymentId;
    if (targetPayId) {
      const { data: payment } = await admin
        .from("payments")
        .select("id, campaign_id, brand_id, payment_type, amount_cents")
        .eq("provider_payment_intent_id", targetPayId)
        .maybeSingle();

      if (payment) {
        await admin
          .from("payments")
          .update({
            status: "refunded",
            refunded_amount_cents: payment.amount_cents,
            refunded_at: new Date().toISOString(),
          })
          .eq("id", payment.id);

        if (payment.campaign_id) {
          await admin
            .from("campaigns")
            .update({ payment_status: "refunded", campaign_status: "paused" })
            .eq("id", payment.campaign_id);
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

  return NextResponse.json({ received: true, event: body.event });
}
