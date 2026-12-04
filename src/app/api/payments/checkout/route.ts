import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { requireAdvertiserAccess } from "@/lib/advertising/auth";
import {
  createStripeCheckoutSession,
  isStripeConfigured,
} from "@/lib/payments/stripe";
import {
  createRazorpayOrder,
  isRazorpayConfigured,
} from "@/lib/payments/razorpay";
import {
  computeTaxBreakdown,
  DEFAULT_SUBSCRIPTION_PLANS,
  selectEligibleProvider,
} from "@/lib/payments/providerRouter";
import { FORMAT_LABELS, type AdFormatKey } from "@/lib/advertising/config";
import { recordAuditLog } from "@/lib/brand/serverHelpers";

/**
 * Centralized Payment Initialization & Checkout Router.
 * Supports:
 *   - Stripe (International payments)
 *   - Razorpay (Eligible Indian payments)
 *   - Purpose: 'subscription' | 'advertising'
 * Server computes subtotal + configured tax; never trusts browser prices.
 */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const purpose = String(body.purpose ?? "");
  const requestedProvider =
    typeof body.provider === "string" ? body.provider : null;
  const idempotencyKey =
    typeof body.idempotencyKey === "string" && body.idempotencyKey.trim()
      ? body.idempotencyKey.trim()
      : null;

  if (!["subscription", "advertising"].includes(purpose)) {
    return NextResponse.json(
      { error: "purpose must be 'subscription' or 'advertising'." },
      { status: 400 }
    );
  }

  let session;
  let supabase;
  if (purpose === "advertising") {
    const authRes = await requireAdvertiserAccess();
    if (authRes.errorResponse || !authRes.context) return authRes.errorResponse!;
    session = authRes.context.session;
    supabase = authRes.context.supabase;
  } else {
    const roleRes = await requireRole(["brand_owner", "admin"]);
    if (roleRes.errorResponse || !roleRes.session) return roleRes.errorResponse;
    session = roleRes.session;
    const { createSupabaseServerClient } = await import("@/lib/supabase/server");
    supabase = await createSupabaseServerClient();
    if (!supabase) return supabaseNotConfiguredResponse();
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY is required for payment ledger writes." },
      { status: 503 }
    );
  }

  // Return existing transaction if idempotencyKey already created
  if (idempotencyKey) {
    const { data: existingTx } = await admin
      .from("payments")
      .select("*")
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    if (existingTx) {
      return NextResponse.json({
        deduplicated: true,
        paymentId: existingTx.id,
        provider: existingTx.provider,
        invoiceNumber: existingTx.invoice_number,
        status: existingTx.status,
      });
    }
  }

  // Load configurable tax settings
  const { data: taxCfg } = await supabase
    .from("tax_settings")
    .select("*")
    .limit(1)
    .maybeSingle();
  const taxRateBps = taxCfg?.default_tax_rate_bps ?? 0;

  let brandId = "";
  let brandCountry = "United States";
  let brandName = "Brand";
  let subtotalCents = 0;
  let currency = "USD";
  let description = "";
  let campaignId: string | null = null;
  let targetPlan: string | null = null;
  let billingCycle: string | null = null;

  if (purpose === "advertising") {
    campaignId = String(body.campaignId ?? "").trim();
    if (!campaignId) {
      return NextResponse.json(
        { error: "campaignId is required for advertising checkout." },
        { status: 400 }
      );
    }

    const { data: camp } = await supabase
      .from("campaigns")
      .select("*, brands(id, owner_id, name, country)")
      .eq("id", campaignId)
      .single();

    if (!camp) {
      return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    }
    const brandRel = camp.brands as unknown as {
      id: string;
      owner_id: string;
      name: string;
      country: string;
    } | null;

    if (
      camp.advertiser_id !== session.userId &&
      brandRel?.owner_id !== session.userId &&
      session.role !== "admin"
    ) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    if (camp.payment_status === "confirmed") {
      return NextResponse.json(
        { error: "Campaign is already paid." },
        { status: 409 }
      );
    }

    brandId = camp.brand_id ?? "";
    brandCountry = brandRel?.country ?? camp.target_country ?? "United States";
    brandName = brandRel?.name ?? "Advertiser";
    subtotalCents = camp.budget_cents;
    currency = camp.currency ?? "USD";
    const fmtLabel =
      FORMAT_LABELS[camp.format_key as AdFormatKey] ?? "Advertising Campaign";
    description = `BRANDORA Ad · ${camp.name} (${fmtLabel})`;
  } else {
    brandId = String(body.brandId ?? "").trim();
    targetPlan = String(body.targetPlan ?? "pro");
    billingCycle = body.billingCycle === "annual" ? "annual" : "monthly";

    if (!brandId || !["pro", "business"].includes(targetPlan)) {
      return NextResponse.json(
        { error: "brandId and valid paid targetPlan (pro or business) are required." },
        { status: 400 }
      );
    }

    const { data: brand } = await supabase
      .from("brands")
      .select("id, owner_id, name, country")
      .eq("id", brandId)
      .single();

    if (!brand || (brand.owner_id !== session.userId && session.role !== "admin")) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const { data: planRow } = await supabase
      .from("subscription_plans")
      .select("*")
      .eq("plan_key", targetPlan)
      .maybeSingle();

    const fallback = DEFAULT_SUBSCRIPTION_PLANS.find(
      (p) => p.plan_key === targetPlan
    )!;
    subtotalCents =
      billingCycle === "annual"
        ? planRow?.annual_price_cents ?? fallback.annual_price_cents
        : planRow?.monthly_price_cents ?? fallback.monthly_price_cents;
    currency = planRow?.currency ?? "USD";
    brandCountry = brand.country ?? "United States";
    brandName = brand.name;
    description = `BRANDORA ${targetPlan.toUpperCase()} Plan (${billingCycle}) for ${brandName}`;
  }

  const provider = selectEligibleProvider({
    country: brandCountry,
    currency: typeof body.currency === "string" ? body.currency : currency,
    requestedProvider,
  });

  if (provider === "stripe" && !isStripeConfigured()) {
    return NextResponse.json(
      {
        error:
          "Stripe is selected for international payment but STRIPE_SECRET_KEY is not configured.",
        provider: "stripe",
        configured: false,
      },
      { status: 503 }
    );
  }
  if (provider === "razorpay" && !isRazorpayConfigured()) {
    return NextResponse.json(
      {
        error:
          "Razorpay is selected for eligible Indian payment but RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not configured.",
        provider: "razorpay",
        configured: false,
      },
      { status: 503 }
    );
  }

  const tax = computeTaxBreakdown({ subtotalCents, taxRateBps });
  const invoicePrefix = (brandId || campaignId || session.userId).slice(0, 6).toUpperCase();
  const invoiceNumber = `INV-${Date.now()}-${invoicePrefix}`;

  const { data: paymentRow, error: payErr } = await admin
    .from("payments")
    .insert({
      user_id: session.userId,
      brand_id: brandId || null,
      campaign_id: campaignId,
      amount_cents: tax.totalCents,
      subtotal_cents: tax.subtotalCents,
      tax_cents: tax.taxCents,
      tax_rate_bps: tax.taxRateBps,
      currency: provider === "razorpay" && body.currency === "INR" ? "INR" : currency,
      payment_type: purpose,
      status: "pending",
      provider,
      invoice_number: invoiceNumber,
      idempotency_key: idempotencyKey,
      billing_cycle: billingCycle,
      target_plan: targetPlan,
      metadata: {
        description,
        brandCountry,
      },
    })
    .select()
    .single();

  if (payErr || !paymentRow) {
    return NextResponse.json(
      { error: payErr?.message ?? "Failed to create transaction record." },
      { status: 400 }
    );
  }

  const origin =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    new URL(request.url).origin;
  const returnBase =
    purpose === "advertising" ? "/dashboard/advertising" : "/dashboard/brand";

  try {
    if (provider === "stripe") {
      const stripeSession = await createStripeCheckoutSession({
        amountCents: tax.totalCents,
        currency,
        productName: description,
        description: `${brandName} · Invoice ${invoiceNumber}`,
        successUrl: `${origin}${returnBase}?checkout=success&provider=stripe&session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${origin}${returnBase}?checkout=cancelled`,
        customerEmail: session.email,
        metadata: {
          paymentId: paymentRow.id,
          brandId,
          userId: session.userId,
          purpose,
          invoiceNumber,
          ...(campaignId ? { campaignId } : {}),
          ...(targetPlan ? { targetPlan } : {}),
        },
      });

      await admin
        .from("payments")
        .update({
          provider_checkout_id: stripeSession.id,
          provider_reference: stripeSession.id,
        })
        .eq("id", paymentRow.id);

      await recordAuditLog(supabase, {
        brandId: brandId || undefined,
        action: `payment.${purpose}_stripe_initialized`,
        entityType: "payment",
        entityId: paymentRow.id,
        metadata: { stripeSessionId: stripeSession.id, invoiceNumber },
      });

      return NextResponse.json({
        provider: "stripe",
        checkoutUrl: stripeSession.url,
        sessionId: stripeSession.id,
        paymentId: paymentRow.id,
        invoiceNumber,
        tax,
      });
    }

    // Razorpay Order creation
    const rzpCurrency = body.currency === "INR" ? "INR" : currency;
    const order = await createRazorpayOrder({
      amountSubunits: tax.totalCents,
      currency: rzpCurrency,
      receipt: invoiceNumber,
      notes: {
        paymentId: paymentRow.id,
        brandId,
        userId: session.userId,
        purpose,
        invoiceNumber,
        ...(campaignId ? { campaignId } : {}),
        ...(targetPlan ? { targetPlan } : {}),
      },
    });

    await admin
      .from("payments")
      .update({
        provider_checkout_id: order.id,
        provider_reference: order.id,
      })
      .eq("id", paymentRow.id);

    await recordAuditLog(supabase, {
      brandId: brandId || undefined,
      action: `payment.${purpose}_razorpay_initialized`,
      entityType: "payment",
      entityId: paymentRow.id,
      metadata: { razorpayOrderId: order.id, invoiceNumber },
    });

    return NextResponse.json({
      provider: "razorpay",
      orderId: order.id,
      amountSubunits: order.amount,
      currency: order.currency,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? process.env.RAZORPAY_KEY_ID,
      paymentId: paymentRow.id,
      invoiceNumber,
      tax,
      description,
    });
  } catch (err) {
    await admin
      .from("payments")
      .update({ status: "failed" })
      .eq("id", paymentRow.id);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Payment provider initialization failed.",
      },
      { status: 502 }
    );
  }
}
