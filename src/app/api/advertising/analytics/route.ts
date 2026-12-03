import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { computeCtrPercent } from "@/lib/advertising/config";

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
  const campaignId = searchParams.get("campaignId");
  const range = searchParams.get("range") ?? "30d";

  const days =
    range === "7d" ? 7 : range === "90d" ? 90 : range === "all" ? null : 30;
  const sinceIso = days
    ? new Date(Date.now() - days * 86400 * 1000).toISOString()
    : null;

  let campQuery = supabase
    .from("campaigns")
    .select(
      "id, brand_id, name, format_key, budget_cents, currency, start_date, end_date, campaign_status, approval_status, payment_status, advertisements(id, placement, format)"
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
    return NextResponse.json({
      range,
      totals: {
        impressions: 0,
        clicks: 0,
        ctrPercent: 0,
        totalSpentCents: 0,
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

  let clkQ = supabase
    .from("clicks")
    .select("campaign_id, advertisement_id, created_at")
    .in("campaign_id", campaignIds)
    .eq("target_type", "advertisement");
  if (sinceIso) clkQ = clkQ.gte("created_at", sinceIso);

  let payQ = supabase
    .from("payments")
    .select("campaign_id, amount_cents, refunded_amount_cents, status")
    .in("campaign_id", campaignIds)
    .in("status", ["succeeded", "refunded"]);

  const [impRes, clkRes, payRes] = await Promise.all([impQ, clkQ, payQ]);

  const impressions = impRes.data ?? [];
  const clicks = clkRes.data ?? [];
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

  const placementMap = new Map<
    string,
    { impressions: number; clicks: number }
  >();
  const campaignStatMap = new Map<
    string,
    { impressions: number; clicks: number }
  >();
  const dailyMap = new Map<string, { impressions: number; clicks: number }>();

  for (const i of impressions) {
    const p = i.placement || "homepage";
    const pm = placementMap.get(p) ?? { impressions: 0, clicks: 0 };
    pm.impressions += 1;
    placementMap.set(p, pm);

    const cm = campaignStatMap.get(i.campaign_id) ?? {
      impressions: 0,
      clicks: 0,
    };
    cm.impressions += 1;
    campaignStatMap.set(i.campaign_id, cm);

    const day = i.created_at.slice(0, 10);
    const dm = dailyMap.get(day) ?? { impressions: 0, clicks: 0 };
    dm.impressions += 1;
    dailyMap.set(day, dm);
  }

  for (const cl of clicks) {
    const p =
      (cl.advertisement_id ? adToPlacement.get(cl.advertisement_id) : null) ||
      (cl.campaign_id ? campToPlacement.get(cl.campaign_id) : null) ||
      "homepage";
    const pm = placementMap.get(p) ?? { impressions: 0, clicks: 0 };
    pm.clicks += 1;
    placementMap.set(p, pm);

    if (cl.campaign_id) {
      const cm = campaignStatMap.get(cl.campaign_id) ?? {
        impressions: 0,
        clicks: 0,
      };
      cm.clicks += 1;
      campaignStatMap.set(cl.campaign_id, cm);
    }

    const day = cl.created_at.slice(0, 10);
    const dm = dailyMap.get(day) ?? { impressions: 0, clicks: 0 };
    dm.clicks += 1;
    dailyMap.set(day, dm);
  }

  const spentByCampaign = new Map<string, number>();
  let totalSpentCents = 0;
  for (const p of payments) {
    const net =
      p.status === "succeeded"
        ? p.amount_cents
        : Math.max(0, p.amount_cents - (p.refunded_amount_cents ?? 0));
    totalSpentCents += net;
    if (p.campaign_id) {
      spentByCampaign.set(
        p.campaign_id,
        (spentByCampaign.get(p.campaign_id) ?? 0) + net
      );
    }
  }

  const totalImpressions = impressions.length;
  const totalClicks = clicks.length;

  const byPlacement = Array.from(placementMap.entries()).map(
    ([placement, stats]) => ({
      placement,
      impressions: stats.impressions,
      clicks: stats.clicks,
      ctrPercent: computeCtrPercent(stats.clicks, stats.impressions),
    })
  );

  const byCampaign = rows.map((c) => {
    const stats = campaignStatMap.get(c.id) ?? { impressions: 0, clicks: 0 };
    const durationDays = Math.max(
      1,
      Math.ceil(
        (new Date(c.end_date).getTime() - new Date(c.start_date).getTime()) /
          86400000
      )
    );
    return {
      id: c.id,
      name: c.name,
      formatKey: c.format_key,
      placement: campToPlacement.get(c.id) ?? "homepage",
      status: c.campaign_status,
      paymentStatus: c.payment_status,
      approvalStatus: c.approval_status,
      durationDays,
      spentCents: spentByCampaign.get(c.id) ?? 0,
      impressions: stats.impressions,
      clicks: stats.clicks,
      ctrPercent: computeCtrPercent(stats.clicks, stats.impressions),
    };
  });

  const dailySeries = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, stats]) => ({
      date,
      impressions: stats.impressions,
      clicks: stats.clicks,
      ctrPercent: computeCtrPercent(stats.clicks, stats.impressions),
    }));

  return NextResponse.json({
    range,
    totals: {
      impressions: totalImpressions,
      clicks: totalClicks,
      ctrPercent: computeCtrPercent(totalClicks, totalImpressions),
      totalSpentCents,
      activeCampaigns: rows.filter((c) => c.campaign_status === "active").length,
    },
    byPlacement,
    byCampaign,
    dailySeries,
  });
}
