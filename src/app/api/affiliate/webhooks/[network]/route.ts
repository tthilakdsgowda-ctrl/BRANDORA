import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  AFFILIATE_NETWORK_SPECS,
  calculateCommissionCents,
  convertToUsdEquivalentCents,
  verifyAffiliateWebhookSignature,
  type AffiliateNetworkKey,
  type CommissionStatus,
} from "@/lib/affiliate/networks";
import { checkPublicRateLimit } from "@/lib/security/trust";

const VALID_STATUSES = new Set<CommissionStatus>([
  "pending",
  "approved",
  "rejected",
  "cancelled",
  "reversed",
  "adjusted",
  "paid",
]);

/**
 * S2S Postback URL handler (GET ?tx_id=...&amount_cents=...&commission_cents=...&status=...&sig=...)
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ network: string }> }
) {
  const { network } = await context.params;
  const networkKey = network.trim() as AffiliateNetworkKey;

  if (!(networkKey in AFFILIATE_NETWORK_SPECS)) {
    return NextResponse.json(
      { error: "Unsupported affiliate network." },
      { status: 404 }
    );
  }
  if (!checkPublicRateLimit(`aff-postback:${networkKey}`, 120, 60 * 1000)) {
    return NextResponse.json({ error: "Webhook rate limit exceeded." }, { status: 429 });
  }

  const { searchParams } = new URL(request.url);
  const sig = searchParams.get("sig");
  const canonicalQuery = [
    searchParams.get("tx_id") ?? "",
    searchParams.get("amount_cents") ?? "0",
    searchParams.get("commission_cents") ?? "0",
    searchParams.get("status") ?? "pending",
  ].join(":");

  const sigCheck = verifyAffiliateWebhookSignature({
    networkKey,
    rawBody: canonicalQuery,
    signatureHeader: sig,
  });

  if (!sigCheck.configured) {
    return NextResponse.json(
      { error: `${AFFILIATE_NETWORK_SPECS[networkKey].webhookSecretEnvName} is not configured.` },
      { status: 503 }
    );
  }
  if (!sigCheck.valid) {
    return NextResponse.json({ error: "Invalid postback signature." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return supabaseNotConfiguredResponse();

  const { data: netRow } = await admin
    .from("affiliate_networks")
    .select("id, partnership_status, is_active")
    .eq("network_key", networkKey)
    .single();

  if (!netRow || netRow.partnership_status !== "approved" || !netRow.is_active) {
    return NextResponse.json(
      { error: "Affiliate network is not approved/active." },
      { status: 403 }
    );
  }

  const extId = (searchParams.get("tx_id") ?? "").trim();
  const status = (searchParams.get("status") ?? "pending") as CommissionStatus;
  if (!extId || !VALID_STATUSES.has(status)) {
    return NextResponse.json({ error: "Invalid postback parameters." }, { status: 400 });
  }

  const currency = (searchParams.get("currency") ?? "USD").toUpperCase();
  const commCents = Math.max(0, Math.round(Number(searchParams.get("commission_cents") ?? 0)));
  const fxRate = Number(searchParams.get("fx_rate") ?? 1) || 1;

  const { error } = await admin
    .from("affiliate_conversions")
    .upsert(
      {
        network_id: netRow.id,
        external_transaction_id: extId,
        tracking_code: searchParams.get("subid"),
        order_amount_cents: Math.max(0, Math.round(Number(searchParams.get("amount_cents") ?? 0))),
        commission_amount_cents: commCents,
        currency,
        fx_rate_to_usd: fxRate,
        usd_equivalent_cents: convertToUsdEquivalentCents(commCents, currency, fxRate),
        commission_status: status,
        source_method: "postback",
      },
      { onConflict: "network_id,external_transaction_id" }
    );

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ received: true, method: "postback" });
}

/**
 * Affiliate Network Conversion Webhook Receiver (POST).
 * - Verifies HMAC-SHA256 webhook signature against server-only env secret.
 * - Rejects unapproved/inactive network partnerships.
 * - Deduplicates via unique (network_id, external_transaction_id).
 * - Handles pending, approved, rejected, cancelled, reversed, adjusted & paid events.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ network: string }> }
) {
  const { network } = await context.params;
  const networkKey = network.trim() as AffiliateNetworkKey;

  if (!(networkKey in AFFILIATE_NETWORK_SPECS)) {
    return NextResponse.json(
      { error: "Unsupported affiliate network." },
      { status: 404 }
    );
  }
  if (!checkPublicRateLimit(`aff-webhook:${networkKey}`, 120, 60 * 1000)) {
    return NextResponse.json({ error: "Webhook rate limit exceeded." }, { status: 429 });
  }

  const rawBody = await request.text();
  const sigHeader =
    request.headers.get("x-affiliate-signature") ??
    request.headers.get("x-webhook-signature");

  const sigCheck = verifyAffiliateWebhookSignature({
    networkKey,
    rawBody,
    signatureHeader: sigHeader,
  });

  if (!sigCheck.configured) {
    return NextResponse.json(
      { error: `${AFFILIATE_NETWORK_SPECS[networkKey].webhookSecretEnvName} is not configured.` },
      { status: 503 }
    );
  }
  if (!sigCheck.valid) {
    return NextResponse.json(
      { error: "Invalid affiliate webhook signature." },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return supabaseNotConfiguredResponse();

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const { data: netRow } = await admin
    .from("affiliate_networks")
    .select("*")
    .eq("network_key", networkKey)
    .single();

  if (!netRow || netRow.partnership_status !== "approved" || !netRow.is_active) {
    return NextResponse.json(
      { error: "Affiliate network partnership is not approved/active." },
      { status: 403 }
    );
  }

  const externalTransactionId = String(
    payload.externalTransactionId ?? payload.transactionId ?? ""
  ).trim();
  const trackingCode =
    typeof payload.trackingCode === "string" ? payload.trackingCode.trim() : null;
  const orderAmountCents = Math.round(Number(payload.orderAmountCents ?? 0));
  const commissionType = payload.commissionType === "fixed" ? "fixed" : "percentage";
  const commissionRateBps =
    payload.commissionRateBps !== undefined ? Math.round(Number(payload.commissionRateBps)) : null;
  const reportedCommission =
    payload.commissionAmountCents !== undefined ? Number(payload.commissionAmountCents) : null;
  const commissionAmountCents = calculateCommissionCents({
    reportedCommissionCents: reportedCommission,
    orderAmountCents,
    commissionType,
    commissionRateBps,
    fixedCommissionCents:
      payload.fixedCommissionCents !== undefined ? Number(payload.fixedCommissionCents) : null,
  });

  const currency = String(payload.currency ?? "USD").toUpperCase();
  const fxRate = Number(payload.fxRateToUsd ?? 1) || 1;
  const adjustmentDeltaCents =
    payload.adjustmentDeltaCents !== undefined
      ? Math.round(Number(payload.adjustmentDeltaCents))
      : 0;
  const adjustmentReason =
    typeof payload.adjustmentReason === "string" ? payload.adjustmentReason.trim() : null;
  const commissionStatus = String(payload.commissionStatus ?? "pending") as CommissionStatus;
  const reversalReason =
    typeof payload.reversalReason === "string" ? payload.reversalReason.trim() : null;

  if (
    !externalTransactionId ||
    !VALID_STATUSES.has(commissionStatus) ||
    !Number.isFinite(orderAmountCents) ||
    orderAmountCents < 0 ||
    !Number.isFinite(commissionAmountCents) ||
    commissionAmountCents < 0
  ) {
    await admin.from("affiliate_integration_logs").insert({
      network_id: netRow.id,
      severity: "error",
      event_type: "webhook.invalid_payload",
      message: `Invalid conversion payload received from ${networkKey}.`,
    });
    return NextResponse.json(
      { error: "Invalid conversion transaction fields." },
      { status: 400 }
    );
  }

  const { data: existing } = await admin
    .from("affiliate_conversions")
    .select("*")
    .eq("network_id", netRow.id)
    .eq("external_transaction_id", externalTransactionId)
    .maybeSingle();

  if (existing) {
    if (
      existing.commission_status === commissionStatus &&
      existing.commission_amount_cents === commissionAmountCents &&
      (existing.adjustment_delta_cents ?? 0) === adjustmentDeltaCents
    ) {
      return NextResponse.json({
        received: true,
        deduplicated: true,
        conversionId: existing.id,
      });
    }

    const nowIso = new Date().toISOString();
    const statusUpdates: Record<string, unknown> = {
      commission_status: commissionStatus,
      commission_amount_cents: commissionAmountCents,
      fx_rate_to_usd: fxRate,
      usd_equivalent_cents: convertToUsdEquivalentCents(
        Math.max(0, commissionAmountCents + adjustmentDeltaCents),
        currency,
        fxRate
      ),
      adjustment_delta_cents: adjustmentDeltaCents,
      adjustment_reason: adjustmentReason,
      raw_payload: payload,
    };
    if (commissionStatus === "approved") statusUpdates.confirmed_at = nowIso;
    if (commissionStatus === "paid") statusUpdates.paid_at = nowIso;
    if (["reversed", "rejected", "cancelled"].includes(commissionStatus)) {
      statusUpdates.reversed_at = nowIso;
      statusUpdates.reversal_reason =
        reversalReason ?? `Network reported ${commissionStatus}`;
    }

    const { data: updated, error: upErr } = await admin
      .from("affiliate_conversions")
      .update(statusUpdates)
      .eq("id", existing.id)
      .select()
      .single();

    if (upErr) return NextResponse.json({ error: upErr.message }, { status: 400 });

    await admin.from("audit_logs").insert({
      action: `affiliate_conversion.${commissionStatus}`,
      entity_type: "affiliate_conversion",
      entity_id: existing.id,
      previous_value: { commission_status: existing.commission_status },
      new_value: { commission_status: commissionStatus, adjustmentDeltaCents },
      reason: reversalReason ?? adjustmentReason,
    });

    return NextResponse.json({ received: true, updated: true, conversion: updated });
  }

  let clickId: string | null = null;
  let merchantId: string | null = null;
  let affProdId: string | null = null;
  let brandId: string | null = null;
  let productId: string | null = null;
  let countryCode: string | null = null;

  if (trackingCode) {
    const { data: clickRow } = await admin
      .from("affiliate_clicks")
      .select("id, merchant_id, affiliate_product_id, brand_id, product_id, country_code")
      .eq("tracking_code", trackingCode)
      .order("clicked_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (clickRow) {
      clickId = clickRow.id;
      merchantId = clickRow.merchant_id;
      affProdId = clickRow.affiliate_product_id;
      brandId = clickRow.brand_id;
      productId = clickRow.product_id;
      countryCode = clickRow.country_code;
    }
  }

  const nowIso = new Date().toISOString();
  const netCommCents = Math.max(0, commissionAmountCents + adjustmentDeltaCents);
  const { data: created, error: insErr } = await admin
    .from("affiliate_conversions")
    .insert({
      network_id: netRow.id,
      merchant_id: merchantId,
      affiliate_product_id: affProdId,
      brand_id: brandId,
      product_id: productId,
      country_code: countryCode,
      affiliate_click_id: clickId,
      tracking_code: trackingCode,
      external_transaction_id: externalTransactionId,
      order_amount_cents: orderAmountCents,
      commission_amount_cents: commissionAmountCents,
      commission_type: commissionType,
      commission_rate_bps: commissionRateBps,
      currency,
      fx_rate_to_usd: fxRate,
      usd_equivalent_cents: convertToUsdEquivalentCents(netCommCents, currency, fxRate),
      adjustment_delta_cents: adjustmentDeltaCents,
      adjustment_reason: adjustmentReason,
      commission_status: commissionStatus,
      source_method: "webhook",
      reversal_reason: reversalReason,
      confirmed_at: ["approved", "paid", "adjusted"].includes(commissionStatus) ? nowIso : null,
      paid_at: commissionStatus === "paid" ? nowIso : null,
      reversed_at: ["reversed", "rejected", "cancelled"].includes(commissionStatus) ? nowIso : null,
      raw_payload: payload,
    })
    .select()
    .single();

  if (insErr) {
    return NextResponse.json({ error: insErr.message }, { status: 400 });
  }

  await admin
    .from("affiliate_networks")
    .update({ last_sync_at: nowIso, last_error: null })
    .eq("id", netRow.id);

  return NextResponse.json({ received: true, conversion: created }, { status: 201 });
}
