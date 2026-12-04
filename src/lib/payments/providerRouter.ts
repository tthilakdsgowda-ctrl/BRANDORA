import type { SupabaseClient } from "@supabase/supabase-js";
import { createStripeRefund, isStripeConfigured } from "@/lib/payments/stripe";
import { createRazorpayRefund, isRazorpayConfigured } from "@/lib/payments/razorpay";
import { dispatchNotification } from "@/lib/brand/serverHelpers";

export type PaymentProvider = "stripe" | "razorpay";

export interface SubscriptionPlanConfig {
  plan_key: "free" | "pro" | "business";
  name: string;
  description: string;
  monthly_price_cents: number;
  annual_price_cents: number;
  currency: string;
  product_limit: number;
  features: string[];
  is_active: boolean;
  sort_order: number;
}

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlanConfig[] = [
  {
    plan_key: "free",
    name: "Free",
    description: "Essential global presence for emerging and independent brands.",
    monthly_price_cents: 0,
    annual_price_cents: 0,
    currency: "USD",
    product_limit: 10,
    features: [
      "Public official brand profile",
      "Up to 10 product listings",
      "Basic real-time analytics totals",
      "Standard organic discovery indexing",
    ],
    is_active: true,
    sort_order: 1,
  },
  {
    plan_key: "pro",
    name: "Pro",
    description: "Advanced analytics, expanded catalog quota, and ad readiness.",
    monthly_price_cents: 5000,
    annual_price_cents: 48000,
    currency: "USD",
    product_limit: 250,
    features: [
      "Up to 250 product listings",
      "Daily analytics timeline & CSV export",
      "Priority review eligibility",
      "Advertising campaign access",
    ],
    is_active: true,
    sort_order: 2,
  },
  {
    plan_key: "business",
    name: "Business",
    description: "Scale catalog capacity and enterprise support for global brands.",
    monthly_price_cents: 10000,
    annual_price_cents: 96000,
    currency: "USD",
    product_limit: 1000,
    features: [
      "Up to 1,000 product listings",
      "Full telemetry & CSV reporting",
      "Dedicated billing & tax invoices",
      "Multi-placement advertising support",
    ],
    is_active: true,
    sort_order: 3,
  },
];

/**
 * Selects eligible payment provider by business country, currency, and requested preference.
 * Razorpay is supported for eligible Indian businesses / INR; Stripe handles international payments.
 */
export function selectEligibleProvider(params: {
  country?: string | null;
  currency?: string | null;
  requestedProvider?: string | null;
}): PaymentProvider {
  const countryNorm = (params.country ?? "").trim().toLowerCase();
  const currencyNorm = (params.currency ?? "USD").trim().toUpperCase();
  const isIndia = countryNorm === "india" || countryNorm === "in" || currencyNorm === "INR";

  if (params.requestedProvider === "razorpay" && isIndia) {
    return "razorpay";
  }
  if (params.requestedProvider === "stripe") {
    return "stripe";
  }
  return isIndia ? "razorpay" : "stripe";
}

export function computeTaxBreakdown(params: {
  subtotalCents: number;
  taxRateBps: number;
}): {
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  taxRateBps: number;
} {
  const rate = Math.max(0, Math.min(5000, Math.round(params.taxRateBps)));
  const taxCents = Math.round((params.subtotalCents * rate) / 10000);
  return {
    subtotalCents: params.subtotalCents,
    taxCents,
    totalCents: params.subtotalCents + taxCents,
    taxRateBps: rate,
  };
}

/**
 * Deduplicates incoming webhook events via unique primary key insert on `webhook_events`.
 */
export async function claimWebhookEvent(
  admin: SupabaseClient,
  params: {
    provider: PaymentProvider;
    eventId: string;
    eventType: string;
    payload?: Record<string, unknown>;
  }
): Promise<{ alreadyProcessed: boolean }> {
  const { error } = await admin.from("webhook_events").insert({
    event_id: `${params.provider}:${params.eventId}`,
    provider: params.provider,
    event_type: params.eventType,
    payload: params.payload ?? {},
  });

  if (error) {
    if (error.code === "23505") {
      return { alreadyProcessed: true };
    }
  }
  return { alreadyProcessed: false };
}

/**
 * Idempotently fulfills a confirmed payment across BOTH advertising campaigns & subscriptions.
 * Never activates campaigns or paid subscriptions unless invoked from server-verified payment logic.
 */
export async function fulfillConfirmedPayment(
  admin: SupabaseClient,
  params: {
    paymentId: string;
    providerPaymentIntentId?: string | null;
    providerEventId?: string;
  }
) {
  const { data: payment } = await admin
    .from("payments")
    .select("*")
    .eq("id", params.paymentId)
    .single();

  if (!payment) return null;

  // Idempotent guard: skip duplicate fulfillment if already succeeded
  if (payment.status === "succeeded") {
    return { alreadyFulfilled: true, payment };
  }

  const { data: updatedPayment } = await admin
    .from("payments")
    .update({
      status: "succeeded",
      paid_at: new Date().toISOString(),
      provider_payment_intent_id:
        params.providerPaymentIntentId ?? payment.provider_payment_intent_id,
    })
    .eq("id", payment.id)
    .select()
    .single();

  // 1. Advertising campaign fulfillment
  if (payment.payment_type === "advertising" && payment.campaign_id) {
    const { data: camp } = await admin
      .from("campaigns")
      .select("id, brand_id, advertiser_id, name, approval_status, start_date")
      .eq("id", payment.campaign_id)
      .single();

    if (camp) {
      const isFutureStart =
        camp.start_date && new Date(camp.start_date).getTime() > Date.now();
      const nextStatus =
        camp.approval_status === "approved"
          ? isFutureStart
            ? "scheduled"
            : "active"
          : "under_review";

      await admin
        .from("campaigns")
        .update({
          payment_status: "confirmed",
          campaign_status: nextStatus,
        })
        .eq("id", camp.id);

      await admin.from("audit_logs").insert({
        brand_id: camp.brand_id,
        actor_id: camp.advertiser_id,
        action: "advertising.payment_confirmed",
        entity_type: "campaign",
        entity_id: camp.id,
        metadata: {
          paymentId: payment.id,
          provider: payment.provider,
          providerEventId: params.providerEventId,
          nextStatus,
        },
      });

      await dispatchNotification({
        userId: camp.advertiser_id,
        type: "advertising_approval",
        title: `Payment confirmed for "${camp.name}"`,
        message:
          nextStatus === "active"
            ? "Your campaign is active and serving SPONSORED placements."
            : "Payment confirmed. Your campaign is now Under Review by BRANDORA moderators.",
        linkUrl: "/dashboard/advertising",
      });
    }
  }

  // 2. Subscription fulfillment
  if (payment.payment_type === "subscription" && payment.brand_id) {
    const targetPlan = (payment.target_plan as "pro" | "business") ?? "pro";
    const billingCycle =
      payment.billing_cycle === "annual" ? "annual" : "monthly";
    const days = billingCycle === "annual" ? 365 : 30;
    const periodStart = new Date();
    const periodEnd = new Date(Date.now() + days * 86400 * 1000);

    const { data: planCfg } = await admin
      .from("subscription_plans")
      .select("product_limit")
      .eq("plan_key", targetPlan)
      .maybeSingle();

    const productLimit =
      planCfg?.product_limit ?? (targetPlan === "business" ? 1000 : 250);

    const { data: existingSub } = await admin
      .from("subscriptions")
      .select("id")
      .eq("brand_id", payment.brand_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingSub) {
      await admin
        .from("subscriptions")
        .update({
          plan: targetPlan,
          billing_cycle: billingCycle,
          status: "active",
          product_limit: productLimit,
          provider: payment.provider,
          cancel_at_period_end: false,
          cancelled_at: null,
          pending_plan: null,
          current_period_start: periodStart.toISOString(),
          current_period_end: periodEnd.toISOString(),
          last_payment_id: payment.id,
        })
        .eq("id", existingSub.id);
    } else {
      await admin.from("subscriptions").insert({
        brand_id: payment.brand_id,
        owner_id: payment.user_id,
        plan: targetPlan,
        billing_cycle: billingCycle,
        status: "active",
        product_limit: productLimit,
        provider: payment.provider,
        current_period_start: periodStart.toISOString(),
        current_period_end: periodEnd.toISOString(),
        last_payment_id: payment.id,
      });
    }

    await admin.from("audit_logs").insert({
      brand_id: payment.brand_id,
      actor_id: payment.user_id,
      action: "subscription.activated",
      entity_type: "subscription",
      metadata: {
        paymentId: payment.id,
        targetPlan,
        billingCycle,
        productLimit,
        provider: payment.provider,
      },
    });

    await dispatchNotification({
      userId: payment.user_id,
      type: "subscription_change",
      title: `${targetPlan.toUpperCase()} subscription activated`,
      message: `Your ${billingCycle} ${targetPlan.toUpperCase()} plan is active until ${periodEnd.toISOString().slice(0, 10)}.`,
      linkUrl: "/dashboard/brand",
    });
  }

  return { alreadyFulfilled: false, payment: updatedPayment ?? payment };
}

export async function handleFailedPayment(
  admin: SupabaseClient,
  params: { paymentId: string; reason?: string }
) {
  const { data: payment } = await admin
    .from("payments")
    .select("*")
    .eq("id", params.paymentId)
    .single();

  if (!payment || payment.status === "succeeded") return null;

  await admin
    .from("payments")
    .update({
      status: "failed",
      metadata: {
        ...(typeof payment.metadata === "object" && payment.metadata
          ? payment.metadata
          : {}),
        failureReason: params.reason ?? "Payment failed",
      },
    })
    .eq("id", payment.id);

  if (payment.campaign_id) {
    await admin
      .from("campaigns")
      .update({ payment_status: "failed", campaign_status: "pending_payment" })
      .eq("id", payment.campaign_id);
  }

  await admin.from("audit_logs").insert({
    brand_id: payment.brand_id,
    actor_id: payment.user_id,
    action: "payment.failed",
    entity_type: "payment",
    entity_id: payment.id,
    metadata: { reason: params.reason },
  });

  await dispatchNotification({
    userId: payment.user_id,
    type: "subscription_change",
    title: "Payment failed",
    message:
      params.reason ??
      "Your recent payment attempt did not succeed. Please retry checkout from your dashboard.",
    linkUrl:
      payment.payment_type === "advertising"
        ? "/dashboard/advertising"
        : "/dashboard/brand",
  });

  return payment;
}

/**
 * Processes an admin-approved refund across Stripe or Razorpay.
 */
export async function processProviderRefund(
  admin: SupabaseClient,
  params: { paymentId: string; reason: string; actorUserId: string }
) {
  const { data: payment, error: pErr } = await admin
    .from("payments")
    .select("*")
    .eq("id", params.paymentId)
    .single();

  if (pErr || !payment) {
    throw new Error("Payment transaction not found.");
  }
  if (payment.status !== "succeeded") {
    throw new Error("Only succeeded payments can be refunded.");
  }

  let externalRefundId: string | null = null;

  if (payment.provider === "stripe" && payment.provider_payment_intent_id) {
    if (!isStripeConfigured()) {
      throw new Error("STRIPE_SECRET_KEY is required to refund this payment.");
    }
    const res = await createStripeRefund({
      paymentIntentId: payment.provider_payment_intent_id,
      amountCents: payment.amount_cents,
      reason: "requested_by_customer",
    });
    externalRefundId = res.id;
  } else if (
    payment.provider === "razorpay" &&
    payment.provider_payment_intent_id
  ) {
    if (!isRazorpayConfigured()) {
      throw new Error(
        "RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required to refund this Razorpay payment."
      );
    }
    const res = await createRazorpayRefund({
      paymentId: payment.provider_payment_intent_id,
      amountSubunits: payment.amount_cents,
      notes: { reason: params.reason },
    });
    externalRefundId = res.id;
  }

  const { data: updatedPayment, error: upErr } = await admin
    .from("payments")
    .update({
      status: "refunded",
      refunded_amount_cents: payment.amount_cents,
      refund_reason: params.reason,
      refunded_at: new Date().toISOString(),
      metadata: {
        ...(typeof payment.metadata === "object" && payment.metadata
          ? payment.metadata
          : {}),
        externalRefundId,
        refundedBy: params.actorUserId,
      },
    })
    .eq("id", payment.id)
    .select()
    .single();

  if (upErr) {
    throw new Error(upErr.message);
  }

  if (payment.payment_type === "advertising" && payment.campaign_id) {
    await admin
      .from("campaigns")
      .update({ payment_status: "refunded", campaign_status: "paused" })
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
      .eq("brand_id", payment.brand_id)
      .eq("last_payment_id", payment.id);
  }

  await admin.from("audit_logs").insert({
    brand_id: payment.brand_id,
    actor_id: params.actorUserId,
    action: "payment.refunded",
    entity_type: "payment",
    entity_id: payment.id,
    metadata: {
      provider: payment.provider,
      externalRefundId,
      reason: params.reason,
      amountCents: payment.amount_cents,
    },
  });

  await dispatchNotification({
    userId: payment.user_id,
    type:
      payment.payment_type === "advertising"
        ? "advertising_approval"
        : "subscription_change",
    title: `Refund processed (${payment.invoice_number ?? payment.id.slice(0, 8)})`,
    message: `Your ${payment.payment_type} payment was refunded. Reason: ${params.reason}`,
    linkUrl:
      payment.payment_type === "advertising"
        ? "/dashboard/advertising"
        : "/dashboard/brand",
  });

  return { payment: updatedPayment, externalRefundId };
}
