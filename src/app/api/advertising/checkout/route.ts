import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  createStripeCheckoutSession,
  isStripeConfigured,
} from "@/lib/payments/stripe";
import { FORMAT_LABELS, type AdFormatKey } from "@/lib/advertising/config";
import { recordAuditLog } from "@/lib/brand/serverHelpers";

/**
 * Initiates a server-verified Stripe Checkout Session for an advertising campaign.
 * Strictly NEVER simulates payment or trusts client-supplied amounts.
 */
export async function POST(request: Request) {
  const { errorResponse, session } = await requireRole([
    "brand_owner",
    "admin",
  ]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  if (!isStripeConfigured()) {
    return NextResponse.json(
      {
        error:
          "Stripe payment provider is not configured on this server. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in .env.local.",
        configured: false,
      },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const campaignId = String(body.campaignId ?? "").trim();
  if (!campaignId) {
    return NextResponse.json(
      { error: "campaignId is required." },
      { status: 400 }
    );
  }

  const { data: campaign, error: cErr } = await supabase
    .from("campaigns")
    .select("*, brands(id, owner_id, name)")
    .eq("id", campaignId)
    .single();

  if (cErr || !campaign) {
    return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  }

  const brandRel = campaign.brands as unknown as {
    id: string;
    owner_id: string;
    name: string;
  } | null;

  if (
    campaign.advertiser_id !== session.userId &&
    brandRel?.owner_id !== session.userId &&
    session.role !== "admin"
  ) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  if (campaign.payment_status === "confirmed") {
    return NextResponse.json(
      { error: "This campaign has already been paid." },
      { status: 409 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Server payment writer (SUPABASE_SERVICE_ROLE_KEY) is not configured." },
      { status: 503 }
    );
  }

  const invoiceNumber = `INV-${Date.now()}-${campaign.id.slice(0, 6).toUpperCase()}`;

  const { data: paymentRow, error: payErr } = await admin
    .from("payments")
    .insert({
      user_id: session.userId,
      brand_id: campaign.brand_id,
      campaign_id: campaign.id,
      amount_cents: campaign.budget_cents,
      currency: campaign.currency ?? "USD",
      payment_type: "advertising",
      status: "pending",
      provider: "stripe",
      invoice_number: invoiceNumber,
      metadata: {
        campaignName: campaign.name,
        formatKey: campaign.format_key,
      },
    })
    .select()
    .single();

  if (payErr || !paymentRow) {
    return NextResponse.json(
      { error: payErr?.message ?? "Failed to create pending payment record." },
      { status: 400 }
    );
  }

  const origin =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    new URL(request.url).origin;

  try {
    const formatLabel =
      FORMAT_LABELS[campaign.format_key as AdFormatKey] ?? "Advertising Campaign";

    const stripeSession = await createStripeCheckoutSession({
      amountCents: campaign.budget_cents,
      currency: campaign.currency ?? "USD",
      productName: `BRANDORA Ad · ${campaign.name}`,
      description: `${formatLabel} for ${brandRel?.name ?? "Brand"} (${campaign.start_date.slice(0, 10)} – ${campaign.end_date.slice(0, 10)})`,
      successUrl: `${origin}/dashboard/advertising?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${origin}/dashboard/advertising?checkout=cancelled&campaignId=${campaign.id}`,
      customerEmail: session.email,
      metadata: {
        campaignId: campaign.id,
        brandId: campaign.brand_id,
        paymentId: paymentRow.id,
        userId: session.userId,
        invoiceNumber,
      },
    });

    await admin
      .from("payments")
      .update({
        provider_checkout_id: stripeSession.id,
        provider_reference: stripeSession.id,
      })
      .eq("id", paymentRow.id);

    await admin
      .from("campaigns")
      .update({
        payment_status: "pending",
        campaign_status: "pending_payment",
      })
      .eq("id", campaign.id);

    await recordAuditLog(supabase, {
      brandId: campaign.brand_id,
      action: "advertising.checkout_initiated",
      entityType: "payment",
      entityId: paymentRow.id,
      metadata: {
        campaignId: campaign.id,
        stripeSessionId: stripeSession.id,
        amountCents: campaign.budget_cents,
        invoiceNumber,
      },
    });

    return NextResponse.json({
      checkoutUrl: stripeSession.url,
      sessionId: stripeSession.id,
      paymentId: paymentRow.id,
      invoiceNumber,
    });
  } catch (err) {
    await admin
      .from("payments")
      .update({ status: "failed" })
      .eq("id", paymentRow.id);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to initialize payment session.",
      },
      { status: 502 }
    );
  }
}
