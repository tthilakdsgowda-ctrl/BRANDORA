import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { requireAdvertiserAccess } from "@/lib/advertising/auth";
import {
  isStripeConfigured,
  retrieveStripeCheckoutSession,
} from "@/lib/payments/stripe";
import {
  fetchRazorpayPayment,
  isRazorpayConfigured,
  verifyRazorpayPaymentSignature,
} from "@/lib/payments/razorpay";
import { fulfillConfirmedPayment } from "@/lib/payments/providerRouter";

/**
 * Unified server-side payment verification for Stripe & Razorpay.
 * Strictly NEVER trusts client-reported payment success.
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
    const paymentId = stripeSession.metadata?.paymentId;
    if (!paymentId) {
      return NextResponse.json(
        { error: "Stripe session missing paymentId metadata." },
        { status: 400 }
      );
    }

    const { data: tx } = await admin
      .from("payments")
      .select("id, user_id")
      .eq("id", paymentId)
      .single();

    if (!tx) {
      return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
    }
    if (tx.user_id !== session.userId && session.role !== "admin") {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    if (stripeSession.payment_status === "paid") {
      const result = await fulfillConfirmedPayment(admin, {
        paymentId,
        providerPaymentIntentId: stripeSession.payment_intent,
      });
      return NextResponse.json({
        verified: true,
        provider: "stripe",
        alreadyFulfilled: result?.alreadyFulfilled ?? false,
        payment: result?.payment ?? null,
      });
    }

    return NextResponse.json({
      verified: false,
      provider: "stripe",
      stripePaymentStatus: stripeSession.payment_status,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Stripe verification failed." },
      { status: 400 }
    );
  }
}

export async function POST(request: Request) {
  const { errorResponse, context } = await requireAdvertiserAccess();
  if (errorResponse || !context) return errorResponse!;
  const { session } = context;

  if (!isRazorpayConfigured()) {
    return NextResponse.json(
      { error: "Razorpay is not configured." },
      { status: 503 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const orderId = String(body.razorpay_order_id ?? "");
  const rzpPaymentId = String(body.razorpay_payment_id ?? "");
  const signature = String(body.razorpay_signature ?? "");

  if (
    !verifyRazorpayPaymentSignature({
      orderId,
      paymentId: rzpPaymentId,
      signature,
    })
  ) {
    return NextResponse.json(
      { error: "Invalid Razorpay payment signature." },
      { status: 400 }
    );
  }

  const { data: tx } = await admin
    .from("payments")
    .select("id, user_id")
    .eq("provider_checkout_id", orderId)
    .single();

  if (!tx) {
    return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
  }
  if (tx.user_id !== session.userId && session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  // Cross-verify payment capture directly with Razorpay REST API
  try {
    const gatewayPayment = await fetchRazorpayPayment(rzpPaymentId);
    if (
      gatewayPayment.order_id !== orderId ||
      !["captured", "authorized"].includes(gatewayPayment.status)
    ) {
      return NextResponse.json(
        { error: `Gateway status is ${gatewayPayment.status}.` },
        { status: 400 }
      );
    }

    const result = await fulfillConfirmedPayment(admin, {
      paymentId: tx.id,
      providerPaymentIntentId: rzpPaymentId,
    });

    return NextResponse.json({
      verified: true,
      provider: "razorpay",
      alreadyFulfilled: result?.alreadyFulfilled ?? false,
      payment: result?.payment ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Razorpay verification failed." },
      { status: 400 }
    );
  }
}
