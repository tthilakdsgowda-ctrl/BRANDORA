import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";
import {
  computeAffiliateMetrics,
  type AffiliateConversionRecord,
} from "@/lib/affiliate/networks";

function safeCsvCell(val: unknown): string {
  let str = val === null || val === undefined ? "" : String(val);
  if (/^[=+\-@]/.test(str)) str = `'${str}`;
  return `"${str.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "reports.financial"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "30d";
  const format = searchParams.get("format") ?? "json";
  const report = searchParams.get("report") ?? "commissions";
  const networkFilter = searchParams.get("networkId");

  const days =
    range === "7d" ? 7 : range === "90d" ? 90 : range === "all" ? null : 30;
  const sinceIso = days
    ? new Date(Date.now() - days * 86400 * 1000).toISOString()
    : null;

  let clicksQ = supabase
    .from("affiliate_clicks")
    .select(
      "id, tracking_code, network_id, merchant_id, affiliate_product_id, product_id, brand_id, campaign_id, campaign_source, country_code, is_valid, is_bot_suspected, is_duplicate, redirect_status, clicked_at, affiliate_networks(name), affiliate_merchants(name), brands(name)"
    )
    .order("clicked_at", { ascending: false })
    .limit(5000);
  if (sinceIso) clicksQ = clicksQ.gte("clicked_at", sinceIso);
  if (networkFilter) clicksQ = clicksQ.eq("network_id", networkFilter);

  let convQ = supabase
    .from("affiliate_conversions")
    .select(
      "id, network_id, merchant_id, affiliate_product_id, product_id, brand_id, country_code, tracking_code, external_transaction_id, order_amount_cents, commission_amount_cents, adjustment_delta_cents, adjustment_reason, currency, fx_rate_to_usd, usd_equivalent_cents, commission_status, source_method, reversal_reason, reported_at, affiliate_networks(name), affiliate_merchants(name), brands(name), affiliate_products(product_name)"
    )
    .order("reported_at", { ascending: false })
    .limit(5000);
  if (sinceIso) convQ = convQ.gte("reported_at", sinceIso);
  if (networkFilter) convQ = convQ.eq("network_id", networkFilter);

  const [clicksRes, convRes, netRes, merchRes] = await Promise.all([
    clicksQ,
    convQ,
    supabase.from("affiliate_networks").select("id, name, network_key, partnership_status, is_active"),
    supabase.from("affiliate_merchants").select("id, name, domain, country, network_id"),
  ]);

  const clicks = clicksRes.data ?? [];
  const validClicksTotal = clicks.filter((c) => c.is_valid !== false).length;

  const conversions = (convRes.data ?? []) as unknown as (AffiliateConversionRecord & {
    id: string;
    network_id: string;
    merchant_id: string | null;
    affiliate_product_id: string | null;
    product_id: string | null;
    brand_id: string | null;
    country_code: string | null;
    tracking_code: string | null;
    external_transaction_id: string;
    currency: string;
    source_method: string;
    reversal_reason: string | null;
    adjustment_reason: string | null;
    reported_at: string;
    affiliate_networks?: { name?: string } | null;
    affiliate_merchants?: { name?: string } | null;
    brands?: { name?: string } | null;
    affiliate_products?: { product_name?: string } | null;
  })[];

  const summary = computeAffiliateMetrics(clicks.length, conversions, validClicksTotal);

  const byNetwork = (netRes.data ?? []).map((n) => {
    const nClicks = clicks.filter((c) => c.network_id === n.id);
    const nValid = nClicks.filter((c) => c.is_valid !== false).length;
    const nConvs = conversions.filter((c) => c.network_id === n.id);
    return {
      id: n.id,
      name: n.name,
      networkKey: n.network_key,
      partnershipStatus: n.partnership_status,
      isActive: n.is_active,
      ...computeAffiliateMetrics(nClicks.length, nConvs, nValid),
    };
  });

  const byMerchant = (merchRes.data ?? []).map((m) => {
    const mClicks = clicks.filter((c) => c.merchant_id === m.id);
    const mValid = mClicks.filter((c) => c.is_valid !== false).length;
    const mConvs = conversions.filter((c) => c.merchant_id === m.id);
    return {
      id: m.id,
      name: m.name,
      domain: m.domain,
      country: m.country ?? "Global",
      ...computeAffiliateMetrics(mClicks.length, mConvs, mValid),
    };
  });

  // Breakdown by Brand
  const brandKeys = new Map<string, string>();
  for (const c of clicks) {
    if (c.brand_id) {
      const bRel = c.brands as unknown as { name?: string } | null;
      brandKeys.set(c.brand_id, bRel?.name ?? c.brand_id.slice(0, 8));
    }
  }
  for (const cv of conversions) {
    if (cv.brand_id) {
      brandKeys.set(cv.brand_id, cv.brands?.name ?? cv.brand_id.slice(0, 8));
    }
  }
  const byBrand = Array.from(brandKeys.entries()).map(([brandId, name]) => {
    const bClicks = clicks.filter((c) => c.brand_id === brandId);
    const bValid = bClicks.filter((c) => c.is_valid !== false).length;
    const bConvs = conversions.filter((c) => c.brand_id === brandId);
    return {
      id: brandId,
      name,
      ...computeAffiliateMetrics(bClicks.length, bConvs, bValid),
    };
  });

  // Breakdown by Affiliate Product
  const productKeys = new Map<string, string>();
  for (const c of clicks) {
    if (c.affiliate_product_id) {
      productKeys.set(c.affiliate_product_id, productKeys.get(c.affiliate_product_id) ?? c.tracking_code);
    }
  }
  for (const cv of conversions) {
    if (cv.affiliate_product_id) {
      productKeys.set(
        cv.affiliate_product_id,
        cv.affiliate_products?.product_name ?? cv.affiliate_product_id.slice(0, 8)
      );
    }
  }
  const byProduct = Array.from(productKeys.entries()).map(([affProdId, name]) => {
    const pClicks = clicks.filter((c) => c.affiliate_product_id === affProdId);
    const pValid = pClicks.filter((c) => c.is_valid !== false).length;
    const pConvs = conversions.filter((c) => c.affiliate_product_id === affProdId);
    return {
      id: affProdId,
      name,
      ...computeAffiliateMetrics(pClicks.length, pConvs, pValid),
    };
  });

  // Breakdown by Country
  const countrySet = new Set<string>();
  for (const c of clicks) countrySet.add(c.country_code || "Unknown");
  for (const cv of conversions) countrySet.add(cv.country_code || "Unknown");
  const byCountry = Array.from(countrySet.values()).map((country) => {
    const cClicks = clicks.filter((c) => (c.country_code || "Unknown") === country);
    const cValid = cClicks.filter((c) => c.is_valid !== false).length;
    const cConvs = conversions.filter((cv) => (cv.country_code || "Unknown") === country);
    return {
      country,
      ...computeAffiliateMetrics(cClicks.length, cConvs, cValid),
    };
  });

  if (format === "csv") {
    let headers: string[] = [];
    let rows: unknown[][] = [];

    if (report === "clicks") {
      headers = ["Click ID", "Tracking Code", "Network", "Merchant", "Country", "Campaign", "Valid Click", "Redirect Status", "Clicked At"];
      rows = clicks.map((c) => {
        const netRel = c.affiliate_networks as unknown as { name?: string } | null;
        const mRel = c.affiliate_merchants as unknown as { name?: string } | null;
        return [
          c.id,
          c.tracking_code,
          netRel?.name ?? "",
          mRel?.name ?? "",
          c.country_code ?? "Unknown",
          c.campaign_id ?? c.campaign_source,
          c.is_valid ? "yes" : "no",
          c.redirect_status,
          c.clicked_at,
        ];
      });
    } else if (report === "networks") {
      headers = ["Network", "Status", "Total Clicks", "Valid Clicks", "Reported Conversions", "Confirmed Purchases", "Conversion Rate %", "Estimated Pending", "Confirmed Approved", "Reversed", "Net Earnings"];
      rows = byNetwork.map((n) => [
        n.name,
        n.partnershipStatus,
        n.totalClicks,
        n.validClicks,
        n.reportedConversions,
        n.confirmedPurchases,
        n.conversionRatePercent,
        (n.pendingCommissionsCents / 100).toFixed(2),
        (n.approvedCommissionsCents / 100).toFixed(2),
        (n.reversedCommissionsCents / 100).toFixed(2),
        (n.netAffiliateEarningsCents / 100).toFixed(2),
      ]);
    } else if (report === "merchants") {
      headers = ["Merchant", "Domain", "Country", "Clicks", "Valid Clicks", "Confirmed Purchases", "Conversion Rate %", "Pending", "Net Confirmed Earnings"];
      rows = byMerchant.map((m) => [
        m.name,
        m.domain,
        m.country,
        m.totalClicks,
        m.validClicks,
        m.confirmedPurchases,
        m.conversionRatePercent,
        (m.pendingCommissionsCents / 100).toFixed(2),
        (m.netAffiliateEarningsCents / 100).toFixed(2),
      ]);
    } else if (report === "brands") {
      headers = ["Brand", "Total Clicks", "Valid Clicks", "Confirmed Purchases", "Estimated Pending", "Confirmed Earnings"];
      rows = byBrand.map((b) => [
        b.name,
        b.totalClicks,
        b.validClicks,
        b.confirmedPurchases,
        (b.pendingCommissionsCents / 100).toFixed(2),
        (b.netAffiliateEarningsCents / 100).toFixed(2),
      ]);
    } else if (report === "products") {
      headers = ["Affiliate Product", "Total Clicks", "Valid Clicks", "Confirmed Purchases", "Estimated Pending", "Confirmed Earnings"];
      rows = byProduct.map((p) => [
        p.name,
        p.totalClicks,
        p.validClicks,
        p.confirmedPurchases,
        (p.pendingCommissionsCents / 100).toFixed(2),
        (p.netAffiliateEarningsCents / 100).toFixed(2),
      ]);
    } else if (report === "countries") {
      headers = ["Country", "Total Clicks", "Valid Clicks", "Confirmed Purchases", "Estimated Pending", "Confirmed Earnings"];
      rows = byCountry.map((ct) => [
        ct.country,
        ct.totalClicks,
        ct.validClicks,
        ct.confirmedPurchases,
        (ct.pendingCommissionsCents / 100).toFixed(2),
        (ct.netAffiliateEarningsCents / 100).toFixed(2),
      ]);
    } else {
      const filtered =
        report === "purchases"
          ? conversions.filter((c) => ["approved", "paid", "adjusted"].includes(c.commission_status))
          : conversions;
      headers = ["Conversion ID", "Transaction ID", "Network", "Merchant", "Tracking Code", "Order Amount", "Commission", "Adjustment", "Currency", "Status", "Source", "Reversal/Adjustment Reason", "Reported At"];
      rows = filtered.map((c) => [
        c.id,
        c.external_transaction_id,
        c.affiliate_networks?.name ?? "",
        c.affiliate_merchants?.name ?? "",
        c.tracking_code ?? "",
        (c.order_amount_cents / 100).toFixed(2),
        (c.commission_amount_cents / 100).toFixed(2),
        ((c.adjustment_delta_cents ?? 0) / 100).toFixed(2),
        c.currency,
        c.commission_status,
        c.source_method,
        c.reversal_reason ?? c.adjustment_reason ?? "",
        c.reported_at,
      ]);
    }

    const csv = [headers.map(safeCsvCell).join(","), ...rows.map((r) => r.map(safeCsvCell).join(","))].join("\n");
    await writeAdminAuditLog({
      actorId: session.userId,
      action: `affiliate_report.exported_${report}`,
      entityType: "report",
      metadata: { report, range },
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="brandora-affiliate-${report}.csv"`,
      },
    });
  }

  return NextResponse.json({
    range,
    summary,
    byNetwork,
    byMerchant,
    byBrand,
    byProduct,
    byCountry,
    conversions: conversions.slice(0, 100),
    clicks: clicks.slice(0, 50),
  });
}
