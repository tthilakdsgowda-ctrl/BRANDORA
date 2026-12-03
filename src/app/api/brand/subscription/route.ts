import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  dispatchNotification,
  getBrandSubscription,
  recordAuditLog,
} from "@/lib/brand/serverHelpers";
import { DEFAULT_SUBSCRIPTION_PLANS } from "@/lib/payments/providerRouter";

export async function GET(request: Request) {
  const { errorResponse, session } = await requireRole([
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get("brandId");
  if (!brandId) {
    return NextResponse.json(
      { error: "brandId is required." },
      { status: 400 }
    );
  }

  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id, country")
    .eq("id", brandId)
    .single();

  if (
    !brand ||
    (brand.owner_id !== session.userId && session.role !== "admin")
  ) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const [subscription, { data: payments }, { data: plans }] = await Promise.all([
    getBrandSubscription(supabase, brandId),
    supabase
      .from("payments")
      .select(
        "id, amount_cents, subtotal_cents, tax_cents, currency, payment_type, status, provider, invoice_number, billing_cycle, target_plan, paid_at, created_at"
      )
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("subscription_plans")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
  ]);

  return NextResponse.json({
    subscription,
    brandCountry: brand.country,
    plans: plans && plans.length > 0 ? plans : DEFAULT_SUBSCRIPTION_PLANS,
    payments: payments ?? [],
  });
}

/**
 * Subscription lifecycle handler:
 * - upgrade / subscribe / renew -> creates pending_payment request (NEVER activates before gateway webhook/verification)
 * - downgrade -> schedules or applies downgrade to Free
 * - cancel -> marks cancel_at_period_end & notifies owner
 * - admin_status -> admin-only update for pending/active/past_due/cancelled/expired/suspended
 */
export async function POST(request: Request) {
  const { errorResponse, session } = await requireRole([
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const brandId = String(body.brandId ?? "");
  const action = String(body.action ?? "upgrade");
  const targetPlan = String(body.targetPlan ?? "pro") as
    | "free"
    | "pro"
    | "business";
  const billingCycle = body.billingCycle === "annual" ? "annual" : "monthly";

  if (!brandId) {
    return NextResponse.json({ error: "brandId is required." }, { status: 400 });
  }

  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id, name")
    .eq("id", brandId)
    .single();

  if (
    !brand ||
    (brand.owner_id !== session.userId && session.role !== "admin")
  ) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Server payment controller is not configured." },
      { status: 503 }
    );
  }

  // 1. Cancel subscription
  if (action === "cancel") {
    const { data: sub } = await admin
      .from("subscriptions")
      .select("id, plan")
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!sub) {
      return NextResponse.json(
        { error: "No subscription record found." },
        { status: 404 }
      );
    }

    await admin
      .from("subscriptions")
      .update({
        cancel_at_period_end: true,
        cancelled_at: new Date().toISOString(),
        status: sub.plan === "free" ? "active" : "cancelled",
      })
      .eq("id", sub.id);

    await recordAuditLog(supabase, {
      brandId,
      action: "subscription.cancelled",
      entityType: "subscription",
      entityId: sub.id,
    });

    await dispatchNotification({
      userId: brand.owner_id,
      type: "subscription_change",
      title: `Subscription cancelled for "${brand.name}"`,
      message:
        "Your subscription cancellation has been recorded. Renewal billing will stop.",
    });

    return NextResponse.json({ cancelled: true, status: "cancelled" });
  }

  // 2. Downgrade plan (to Free or Pro)
  if (action === "downgrade") {
    if (!["free", "pro"].includes(targetPlan)) {
      return NextResponse.json(
        { error: "Downgrade targetPlan must be free or pro." },
        { status: 400 }
      );
    }

    const { data: sub } = await admin
      .from("subscriptions")
      .select("id, plan")
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!sub) {
      return NextResponse.json(
        { error: "Subscription not found." },
        { status: 404 }
      );
    }

    if (targetPlan === "free") {
      await admin
        .from("subscriptions")
        .update({
          plan: "free",
          product_limit: 10,
          status: "active",
          pending_plan: null,
          cancel_at_period_end: false,
        })
        .eq("id", sub.id);
    } else {
      await admin
        .from("subscriptions")
        .update({ pending_plan: targetPlan })
        .eq("id", sub.id);
    }

    await recordAuditLog(supabase, {
      brandId,
      action: "subscription.downgraded",
      entityType: "subscription",
      entityId: sub.id,
      metadata: { targetPlan },
    });

    await dispatchNotification({
      userId: brand.owner_id,
      type: "subscription_change",
      title: `Plan downgrade scheduled (${targetPlan.toUpperCase()})`,
      message:
        targetPlan === "free"
          ? "Your brand has moved back to the Free tier (10 product listings)."
          : `Downgrade to ${targetPlan.toUpperCase()} recorded for next cycle.`,
    });

    return NextResponse.json({ downgraded: true, targetPlan });
  }

  // 3. Admin-only status transition (past_due, expired, suspended, active, etc.)
  if (action === "admin_status") {
    if (session.role !== "admin") {
      return NextResponse.json({ error: "Admin role required." }, { status: 403 });
    }
    const nextStatus = String(body.status ?? "");
    if (
      ![
        "pending",
        "active",
        "past_due",
        "cancelled",
        "expired",
        "suspended",
      ].includes(nextStatus)
    ) {
      return NextResponse.json(
        { error: "Invalid subscription status." },
        { status: 400 }
      );
    }

    const { data: sub } = await admin
      .from("subscriptions")
      .select("id, plan")
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!sub) {
      return NextResponse.json(
        { error: "Subscription not found." },
        { status: 404 }
      );
    }

    await admin
      .from("subscriptions")
      .update({ status: nextStatus })
      .eq("id", sub.id);

    await recordAuditLog(supabase, {
      brandId,
      action: `subscription.status_${nextStatus}`,
      entityType: "subscription",
      entityId: sub.id,
    });

    await dispatchNotification({
      userId: brand.owner_id,
      type: "subscription_change",
      title: `Subscription status: ${nextStatus.replace("_", " ")}`,
      message: `Your "${brand.name}" subscription status is now ${nextStatus}.`,
    });

    return NextResponse.json({ status: nextStatus });
  }

  // 4. Upgrade / Subscribe / Renew -> strictly pending_payment (use /api/payments/checkout to pay)
  if (!["pro", "business"].includes(targetPlan)) {
    return NextResponse.json(
      { error: "Paid targetPlan must be pro or business." },
      { status: 400 }
    );
  }

  const { data: planRow } = await supabase
    .from("subscription_plans")
    .select("*")
    .eq("plan_key", targetPlan)
    .maybeSingle();

  const fallback = DEFAULT_SUBSCRIPTION_PLANS.find(
    (p) => p.plan_key === targetPlan
  )!;
  const amountCents =
    billingCycle === "annual"
      ? planRow?.annual_price_cents ?? fallback.annual_price_cents
      : planRow?.monthly_price_cents ?? fallback.monthly_price_cents;

  await admin.from("payments").insert({
    user_id: session.userId,
    brand_id: brandId,
    amount_cents: amountCents,
    subtotal_cents: amountCents,
    currency: planRow?.currency ?? "USD",
    payment_type: "subscription",
    status: "pending",
    provider: "stripe",
    billing_cycle: billingCycle,
    target_plan: targetPlan,
    invoice_number: `INV-${Date.now()}-${brandId.slice(0, 6).toUpperCase()}`,
  });

  await recordAuditLog(supabase, {
    brandId,
    action: "subscription.checkout_requested",
    entityType: "subscription",
    metadata: { targetPlan, billingCycle, amountCents },
  });

  await dispatchNotification({
    userId: session.userId,
    type: "subscription_change",
    title: `${targetPlan.toUpperCase()} Plan Checkout Pending for "${brand.name}"`,
    message:
      "Paid plan features remain inactive until server-verified payment is confirmed.",
  });

  return NextResponse.json(
    {
      activated: false,
      status: "pending_payment",
      targetPlan,
      billingCycle,
      amountCents,
      message:
        "Subscription upgrade logged as pending_payment. Use /api/payments/checkout to complete payment via Stripe or Razorpay.",
    },
    { status: 202 }
  );
}
