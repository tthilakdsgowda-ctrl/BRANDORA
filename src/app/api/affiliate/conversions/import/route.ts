import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";
import {
  calculateCommissionCents,
  convertToUsdEquivalentCents,
  type CommissionStatus,
} from "@/lib/affiliate/networks";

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
 * Admin Finance endpoint to import verified network commission reports
 * and manage conversion statuses / adjustments (pending -> approved/paid/adjusted or reversed/rejected/cancelled).
 */
export async function POST(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "financials.read"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const networkId = String(body.networkId ?? "").trim();
  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (!networkId || rows.length === 0) {
    return NextResponse.json(
      { error: "networkId and non-empty rows array are required." },
      { status: 400 }
    );
  }

  const { data: netRow } = await supabase
    .from("affiliate_networks")
    .select("id, network_key, partnership_status, is_active")
    .eq("id", networkId)
    .single();

  if (!netRow || netRow.partnership_status !== "approved" || !netRow.is_active) {
    return NextResponse.json(
      { error: "Cannot import conversions for an unapproved or inactive network." },
      { status: 403 }
    );
  }

  let inserted = 0;
  let updated = 0;
  let deduplicated = 0;
  let errorsCount = 0;

  for (const item of rows) {
    const row = (item ?? {}) as Record<string, unknown>;
    const extId = String(row.externalTransactionId ?? "").trim();
    const orderCents = Math.round(Number(row.orderAmountCents ?? 0));
    const commissionType = row.commissionType === "fixed" ? "fixed" : "percentage";
    const commissionRateBps =
      row.commissionRateBps !== undefined ? Math.round(Number(row.commissionRateBps)) : null;
    const reportedComm =
      row.commissionAmountCents !== undefined ? Number(row.commissionAmountCents) : null;
    const commCents = calculateCommissionCents({
      reportedCommissionCents: reportedComm,
      orderAmountCents: orderCents,
      commissionType,
      commissionRateBps,
      fixedCommissionCents:
        row.fixedCommissionCents !== undefined ? Number(row.fixedCommissionCents) : null,
    });
    const status = String(row.commissionStatus ?? "pending") as CommissionStatus;
    const currency = String(row.currency ?? "USD").toUpperCase();
    const fxRate = Number(row.fxRateToUsd ?? 1) || 1;
    const trackingCode =
      typeof row.trackingCode === "string" ? row.trackingCode.trim() : null;
    const countryCode =
      typeof row.countryCode === "string" && row.countryCode.trim()
        ? row.countryCode.trim().toUpperCase()
        : null;

    if (
      !extId ||
      !VALID_STATUSES.has(status) ||
      !Number.isFinite(orderCents) ||
      orderCents < 0 ||
      !Number.isFinite(commCents) ||
      commCents < 0
    ) {
      errorsCount += 1;
      continue;
    }

    const { data: existing } = await supabase
      .from("affiliate_conversions")
      .select("id, commission_status, commission_amount_cents")
      .eq("network_id", networkId)
      .eq("external_transaction_id", extId)
      .maybeSingle();

    if (existing) {
      if (existing.commission_status === status && existing.commission_amount_cents === commCents) {
        deduplicated += 1;
        continue;
      }
      await supabase
        .from("affiliate_conversions")
        .update({
          commission_status: status,
          commission_amount_cents: commCents,
          fx_rate_to_usd: fxRate,
          usd_equivalent_cents: convertToUsdEquivalentCents(commCents, currency, fxRate),
          reversal_reason:
            typeof row.reversalReason === "string" ? row.reversalReason : null,
        })
        .eq("id", existing.id);
      updated += 1;
      continue;
    }

    let merchantId: string | null = null;
    let affProdId: string | null = null;
    let brandId: string | null = null;
    let productId: string | null = null;
    let clickId: string | null = null;
    let inferredCountry = countryCode;

    if (trackingCode) {
      const { data: clickRow } = await supabase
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
        inferredCountry = inferredCountry ?? clickRow.country_code;
      }
    }

    const { error: insErr } = await supabase
      .from("affiliate_conversions")
      .insert({
        network_id: networkId,
        merchant_id: merchantId,
        affiliate_product_id: affProdId,
        brand_id: brandId,
        product_id: productId,
        country_code: inferredCountry,
        affiliate_click_id: clickId,
        tracking_code: trackingCode,
        external_transaction_id: extId,
        order_amount_cents: orderCents,
        commission_amount_cents: commCents,
        commission_type: commissionType,
        commission_rate_bps: commissionRateBps,
        currency,
        fx_rate_to_usd: fxRate,
        usd_equivalent_cents: convertToUsdEquivalentCents(commCents, currency, fxRate),
        commission_status: status,
        source_method: "report_import",
        raw_payload: row,
      });

    if (insErr) errorsCount += 1;
    else inserted += 1;
  }

  await supabase
    .from("affiliate_networks")
    .update({ last_sync_at: new Date().toISOString() })
    .eq("id", networkId);

  if (errorsCount > 0) {
    await supabase.from("affiliate_integration_logs").insert({
      network_id: networkId,
      severity: "warning",
      event_type: "report_import.partial_errors",
      message: `Report import finished with ${errorsCount} rejected row(s).`,
    });
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "affiliate_conversions.imported",
    entityType: "affiliate_conversion",
    newValue: { networkId, inserted, updated, deduplicated, errorsCount },
  });

  return NextResponse.json({
    imported: true,
    inserted,
    updated,
    deduplicated,
    errorsCount,
  });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "payments.refund"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const conversionId = String(body.conversionId ?? "").trim();
  const commissionStatus = String(body.commissionStatus ?? "") as CommissionStatus;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  const adjustmentDeltaCents =
    body.adjustmentDeltaCents !== undefined
      ? Math.round(Number(body.adjustmentDeltaCents))
      : undefined;

  if (!conversionId || !VALID_STATUSES.has(commissionStatus)) {
    return NextResponse.json(
      { error: "conversionId and valid commissionStatus are required." },
      { status: 400 }
    );
  }
  if (
    ["reversed", "rejected", "cancelled", "adjusted"].includes(commissionStatus) &&
    reason.length < 3
  ) {
    return NextResponse.json(
      {
        error:
          "Descriptive reason (min 3 chars) is required for commission reversal, rejection, cancellation, or adjustment.",
      },
      { status: 400 }
    );
  }

  const { data: before } = await supabase
    .from("affiliate_conversions")
    .select("*")
    .eq("id", conversionId)
    .single();

  if (!before) {
    return NextResponse.json({ error: "Conversion not found." }, { status: 404 });
  }

  const nowIso = new Date().toISOString();
  const updates: Record<string, unknown> = {
    commission_status: commissionStatus,
  };
  if (commissionStatus === "approved") updates.confirmed_at = nowIso;
  if (commissionStatus === "paid") updates.paid_at = nowIso;
  if (["reversed", "rejected", "cancelled"].includes(commissionStatus)) {
    updates.reversed_at = nowIso;
    updates.reversal_reason = reason;
  }
  if (commissionStatus === "adjusted" && adjustmentDeltaCents !== undefined) {
    updates.adjustment_delta_cents = adjustmentDeltaCents;
    updates.adjustment_reason = reason;
    const net = Math.max(0, before.commission_amount_cents + adjustmentDeltaCents);
    updates.usd_equivalent_cents = convertToUsdEquivalentCents(
      net,
      before.currency ?? "USD",
      Number(before.fx_rate_to_usd ?? 1)
    );
  }

  const { data: updated, error } = await supabase
    .from("affiliate_conversions")
    .update(updates)
    .eq("id", conversionId)
    .select()
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "Conversion update failed." },
      { status: 400 }
    );
  }

  const netCommissionCents = Math.max(
    0,
    updated.commission_amount_cents + (updated.adjustment_delta_cents ?? 0)
  );
  if (commissionStatus === "paid" && netCommissionCents > 0) {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const idempotencyKey = `affiliate-paid:${updated.id}`;
      await admin.from("payments").upsert(
        {
          user_id: session.userId,
          brand_id: updated.brand_id ?? null,
          amount_cents: netCommissionCents,
          subtotal_cents: netCommissionCents,
          currency: updated.currency ?? "USD",
          payment_type: "affiliate",
          status: "succeeded",
          provider: "manual_admin",
          provider_reference: updated.external_transaction_id,
          idempotency_key: idempotencyKey,
          invoice_number: `AFF-${updated.external_transaction_id.slice(0, 12)}`,
          paid_at: nowIso,
          metadata: { conversionId: updated.id },
        },
        { onConflict: "idempotency_key" }
      );
    }
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    brandId: before.brand_id ?? undefined,
    action: `affiliate_conversion.${commissionStatus}`,
    entityType: "affiliate_conversion",
    entityId: updated.id,
    previousValue: {
      commission_status: before.commission_status,
      adjustment_delta_cents: before.adjustment_delta_cents ?? 0,
    },
    newValue: {
      commission_status: commissionStatus,
      adjustment_delta_cents: updated.adjustment_delta_cents ?? 0,
    },
    reason,
  });

  return NextResponse.json({ conversion: updated });
}
