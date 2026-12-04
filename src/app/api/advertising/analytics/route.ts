import { NextResponse } from "next/server";
import { requireAdvertiserAccess } from "@/lib/advertising/auth";
import { computeCtrPercent } from "@/lib/advertising/config";

export async function GET(request: Request) {
  const { errorResponse, context } = await requireAdvertiserAccess();
  if (errorResponse || !context) return errorResponse!;
  const { session, supabase } = context;

  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get("brandId");
  const campaignId = searchParams.get("campaignId");
  const range = searchParams.get("range") ?? "30d";
  const fromDate = searchParams.get("from");
  const toDate = searchParams.get("to");
  const format = searchParams.get("format") ?? "json";

  const days =
    range === "7d" ? 7 : range === "90d" ? 90 : range === "all" ? null : 30;
  const sinceIso = fromDate
    ? new Date(fromDate).toISOString()
    : days
    ? new Date(Date.now() - days * 86400 * 1000).toISOString()
    : null;
  const untilIso = toDate ? new Date(toDate).toISOString() : null;

  let campQuery = supabase
    .from("campaigns")
    .select(
      "id, brand_id, name, format_key, pricing_model, budget_cents, spent_cents, currency, start_date, end_date, campaign_status, approval_status, payment_status, advertisements(id, placement, format)"
    );

  if (session.role !== "admin") {
    campQuery = campQuery.eq("advertiser_id", session.userId);
  }
  if (brandId) {
    campQuery = campQuery.eq("brand_id", brandId);
  }
  if (campaignId) {
    campQuery = campQuery.eq("id", campaignId);
  }

  const { data: campaigns, error: campErr } = await campQuery;
  if (campErr) {
    return NextResponse.json({ error: campErr.message }, { status: 400 });
  }

  const rows = campaigns ?? [];
  const campaignIds = rows.map((c) => c.id);

  if (campaignIds.length === 0) {
    if (format === "csv") {
      return new NextResponse("campaign_id,name,placement,status,impressions,clicks,conversions,ctr_percent,budget_cents,spent_cents,remaining_budget_cents\n", {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": "attachment; filename=brandora-ad-report.csv",
        },
      });
    }
    return NextResponse.json({
      range,
      totals: {
        impressions: 0,
        clicks: 0,
        conversions: 0,
        ctrPercent: 0,
        totalSpentCents: 0,
        remainingBudgetCents: 0,
        activeCampaigns: 0,
      },
      byPlacement: [],
      byCampaign: [],
      dailySeries: [],
    });
  }

  let impQ = supabase
    .from("impressions")
    .select("campaign_id, placement, created_at")
    .in("campaign_id", campaignIds);
  if (sinceIso) impQ = impQ.gte("created_at", sinceIso);
  if (untilIso) impQ = impQ.lte("created_at", untilIso);

  let clkQ = supabase
    .from("clicks")
    .select("campaign_id, advertisement_id, created_at")
    .in("campaign_id", campaignIds)
    .eq("target_type", "advertisement");
  if (sinceIso) clkQ = clkQ.gte("created_at", sinceIso);
  if (untilIso) clkQ = clkQ.lte("created_at", untilIso);

  let convQ = supabase
    .from("ad_conversion_events")
    .select("campaign_id, created_at")
    .in("campaign_id", campaignIds);
  if (sinceIso) convQ = convQ.gte("created_at", sinceIso);
  if (untilIso) convQ = convQ.lte("created_at", untilIso);

  const payQ = supabase
    .from("payments")
    .select("campaign_id, amount_cents, refunded_amount_cents, status")
    .in("campaign_id", campaignIds)
    .in("status", ["succeeded", "refunded"]);

  const [impRes, clkRes, convRes, payRes] = await Promise.all([impQ, clkQ, convQ, payQ]);

  const impressions = impRes.data ?? [];
  const clicks = clkRes.data ?? [];
  const conversions = convRes.data ?? [];
  const payments = payRes.data ?? [];

  const adToPlacement = new Map<string, string>();
  const campToPlacement = new Map<string, string>();
  for (const c of rows) {
    const ads = Array.isArray(c.advertisements) ? c.advertisements : [];
    for (const a of ads) {
      adToPlacement.set(a.id, a.placement);
      campToPlacement.set(c.id, a.placement);
    }
  }

  const placementMap = new Map<string, { impressions: number; clicks: number; conversions: number }>();
  const campaignStatMap = new Map<string, { impressions: number; clicks: number; conversions: number }>();
  const dailyMap = new Map<string, { impressions: number; clicks: number; conversions: number }>();

  for (const i of impressions) {
    const p = i.placement || "homepage";
    const pm = placementMap.get(p) ?? { impressions: 0, clicks: 0, conversions: 0 };
    pm.impressions += 1;
    placementMap.set(p, pm);

    const cm = campaignStatMap.get(i.campaign_id) ?? { impressions: 0, clicks: 0, conversions: 0 };
    cm.impressions += 1;
    campaignStatMap.set(i.campaign_id, cm);

    const day = i.created_at.slice(0, 10);
    const dm = dailyMap.get(day) ?? { impressions: 0, clicks: 0, conversions: 0 };
    dm.impressions += 1;
    dailyMap.set(day, dm);
  }

  for (const cl of clicks) {
    const p =
      (cl.advertisement_id ? adToPlacement.get(cl.advertisement_id) : null) ||
      (cl.campaign_id ? campToPlacement.get(cl.campaign_id) : null) ||
      "homepage";
    const pm = placementMap.get(p) ?? { impressions: 0, clicks: 0, conversions: 0 };
    pm.clicks += 1;
    placementMap.set(p, pm);

    if (cl.campaign_id) {
      const cm = campaignStatMap.get(cl.campaign_id) ?? { impressions: 0, clicks: 0, conversions: 0 };
      cm.clicks += 1;
      campaignStatMap.set(cl.campaign_id, cm);
    }

    const day = cl.created_at.slice(0, 10);
    const dm = dailyMap.get(day) ?? { impressions: 0, clicks: 0, conversions: 0 };
    dm.clicks += 1;
    dailyMap.set(day, dm);
  }

  for (const cv of conversions) {
    const p = campToPlacement.get(cv.campaign_id) ?? "homepage";
    const pm = placementMap.get(p) ?? { impressions: 0, clicks: 0, conversions: 0 };
    pm.conversions += 1;
    placementMap.set(p, pm);

    const cm = campaignStatMap.get(cv.campaign_id) ?? { impressions: 0, clicks: 0, conversions: 0 };
    cm.conversions += 1;
    campaignStatMap.set(cv.campaign_id, cm);

    const day = cv.created_at.slice(0, 10);
    const dm = dailyMap.get(day) ?? { impressions: 0, clicks: 0, conversions: 0 };
    dm.conversions += 1;
    dailyMap.set(day, dm);
  }

  const paidByCampaign = new Map<string, number>();
  let totalBilledCents = 0;
  for (const p of payments) {
    const net =
      p.status === "succeeded"
        ? p.amount_cents
        : Math.max(0, p.amount_cents - (p.refunded_amount_cents ?? 0));
    totalBilledCents += net;
    if (p.campaign_id) {
      paidByCampaign.set(p.campaign_id, (paidByCampaign.get(p.campaign_id) ?? 0) + net);
    }
  }

  const totalRemainingBudgetCents = rows.reduce(
    (acc, c) => acc + Math.max(0, (c.budget_cents ?? 0) - (c.spent_cents ?? 0)),
    0
  );

  const byPlacement = Array.from(placementMap.entries()).map(([placement, stats]) => ({
    placement,
    impressions: stats.impressions,
    clicks: stats.clicks,
    conversions: stats.conversions,
    ctrPercent: computeCtrPercent(stats.clicks, stats.impressions),
  }));

  const byCampaign = rows.map((c) => {
    const stats = campaignStatMap.get(c.id) ?? { impressions: 0, clicks: 0, conversions: 0 };
    const durationDays = Math.max(
      1,
      Math.ceil((new Date(c.end_date).getTime() - new Date(c.start_date).getTime()) / 86400000)
    );
    const spentCents =
      c.pricing_model === "flat_rate"
        ? paidByCampaign.get(c.id) ?? c.spent_cents ?? 0
        : c.spent_cents ?? 0;
    const remainingBudgetCents = Math.max(0, (c.budget_cents ?? 0) - (c.spent_cents ?? 0));
    return {
      id: c.id,
      name: c.name,
      formatKey: c.format_key,
      pricingModel: c.pricing_model ?? "flat_rate",
      placement: campToPlacement.get(c.id) ?? "homepage",
      status: c.campaign_status,
      paymentStatus: c.payment_status,
      approvalStatus: c.approval_status,
      startDate: c.start_date,
      endDate: c.end_date,
      durationDays,
      budgetCents: c.budget_cents,
      spentCents,
      remainingBudgetCents,
      impressions: stats.impressions,
      clicks: stats.clicks,
      conversions: stats.conversions,
      ctrPercent: computeCtrPercent(stats.clicks, stats.impressions),
    };
  });

  if (format === "csv") {
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? "");
      const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const header =
      "campaign_id,name,placement,pricing_model,status,start_date,end_date,impressions,clicks,conversions,ctr_percent,budget_cents,spent_cents,remaining_budget_cents";
    const lines = byCampaign.map((r) =>
      [
        r.id,
        r.name,
        r.placement,
        r.pricingModel,
        r.status,
        r.startDate.slice(0, 10),
        r.endDate.slice(0, 10),
        r.impressions,
        r.clicks,
        r.conversions,
        r.ctrPercent,
        r.budgetCents,
        r.spentCents,
        r.remainingBudgetCents,
      ]
        .map(escapeCsv)
        .join(",")
    );
    return new NextResponse([header, ...lines].join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=brandora-ad-report.csv",
      },
    });
  }

  const dailySeries = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, stats]) => ({
      date,
      impressions: stats.impressions,
      clicks: stats.clicks,
      conversions: stats.conversions,
      ctrPercent: computeCtrPercent(stats.clicks, stats.impressions),
    }));

  return NextResponse.json({
    range,
    totals: {
      impressions: impressions.length,
      clicks: clicks.length,
      conversions: conversions.length,
      ctrPercent: computeCtrPercent(clicks.length, impressions.length),
      totalSpentCents: totalBilledCents,
      remainingBudgetCents: totalRemainingBudgetCents,
      activeCampaigns: rows.filter((c) => c.campaign_status === "active").length,
    },
    byPlacement,
    byCampaign,
    dailySeries,
  });
}
