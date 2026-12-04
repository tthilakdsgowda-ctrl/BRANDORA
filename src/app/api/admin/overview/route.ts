import { NextResponse } from "next/server";
import { computeCtrPercent, DEFAULT_AD_PRICING } from "@/lib/advertising/config";
import {
  ADMIN_ROLE_PERMISSIONS,
  requireAdminPermission,
} from "@/lib/admin/rbac";

export async function GET(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "dashboard.read"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "30d";
  const days =
    range === "7d" ? 7 : range === "90d" ? 90 : range === "all" ? null : 30;
  const sinceIso = days
    ? new Date(Date.now() - days * 86400 * 1000).toISOString()
    : null;

  const canFinance = ADMIN_ROLE_PERMISSIONS[
    session.adminRole ?? "super_admin"
  ].has("financials.read");

  let revenuePaymentsQ = supabase
    .from("payments")
    .select(
      "id, campaign_id, amount_cents, refunded_amount_cents, currency, payment_type, status, provider, invoice_number, refund_reason, created_at, profiles(email), campaigns(name)"
    )
    .order("created_at", { ascending: false })
    .limit(50);
  if (sinceIso) revenuePaymentsQ = revenuePaymentsQ.gte("created_at", sinceIso);

  const [
    brandsCountRes,
    verifiedBrandsCountRes,
    pendingBrandsRes,
    verifRes,
    productsCountRes,
    pendingProductsRes,
    customersCountRes,
    activeSubsCountRes,
    activeAdsCountRes,
    adsRes,
    campaignsRes,
    pricingRes,
    usersRes,
    paymentsRes,
    impRes,
    clkRes,
    eventsRes,
  ] = await Promise.all([
    supabase.from("brands").select("id", { count: "exact", head: true }),
    supabase
      .from("brands")
      .select("id", { count: "exact", head: true })
      .eq("is_verified", true),
    supabase
      .from("brands")
      .select(
        "id, owner_id, name, slug, country, official_url, business_email, approval_status, is_verified, created_at"
      )
      .in("approval_status", ["submitted", "under_review", "pending"])
      .order("created_at", { ascending: false }),
    supabase
      .from("brand_verification_requests")
      .select("*, brands(id, name, slug, approval_status)")
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    supabase.from("products").select("id", { count: "exact", head: true }),
    supabase
      .from("products")
      .select("id, title, slug, price_cents, currency, listing_status, brands(name)")
      .eq("listing_status", "pending")
      .order("created_at", { ascending: false }),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "customer"),
    supabase
      .from("subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
    supabase
      .from("campaigns")
      .select("id", { count: "exact", head: true })
      .eq("campaign_status", "active")
      .eq("approval_status", "approved")
      .eq("payment_status", "confirmed"),
    supabase
      .from("advertisements")
      .select(
        "id, campaign_id, headline, placement, format, target_url, creative_url, approval_status, is_paused, brands(name), campaigns(id, name, budget_cents, currency, payment_status, campaign_status)"
      )
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("campaigns")
      .select(
        "id, name, format_key, budget_cents, currency, start_date, end_date, campaign_status, approval_status, payment_status, rejection_reason, policy_accepted, created_at, brands(id, name, slug), profiles(email, full_name)"
      )
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("ad_pricing_configs")
      .select("*")
      .order("sort_order", { ascending: true }),
    supabase
      .from("profiles")
      .select("id, email, full_name, role, admin_role, account_status, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    canFinance
      ? revenuePaymentsQ
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    supabase.from("impressions").select("campaign_id"),
    supabase
      .from("clicks")
      .select("campaign_id")
      .eq("target_type", "advertisement"),
    sinceIso
      ? supabase
          .from("discovery_events")
          .select("event_type, created_at")
          .gte("created_at", sinceIso)
          .limit(2000)
      : supabase
          .from("discovery_events")
          .select("event_type, created_at")
          .limit(2000),
  ]);

  const payments = (paymentsRes.data ?? []) as {
    id: string;
    campaign_id?: string | null;
    amount_cents: number;
    refunded_amount_cents?: number;
    currency: string;
    payment_type: string;
    status: string;
    created_at: string;
  }[];

  const succeededPayments = payments.filter((p) => p.status === "succeeded");
  const totalRevenueCents = canFinance
    ? succeededPayments.reduce((acc, p) => acc + (p.amount_cents ?? 0), 0)
    : 0;
  const adPayments = payments.filter((p) => p.payment_type === "advertising");
  const advertisingRevenueCents = canFinance
    ? adPayments
        .filter((p) => p.status === "succeeded")
        .reduce((acc, p) => acc + (p.amount_cents ?? 0), 0)
    : 0;
  const refundedRevenueCents = canFinance
    ? adPayments
        .filter((p) => p.status === "refunded")
        .reduce(
          (acc, p) => acc + (p.refunded_amount_cents || p.amount_cents || 0),
          0
        )
    : 0;

  const impMap = new Map<string, number>();
  for (const row of impRes.data ?? []) {
    impMap.set(row.campaign_id, (impMap.get(row.campaign_id) ?? 0) + 1);
  }
  const clkMap = new Map<string, number>();
  for (const row of clkRes.data ?? []) {
    if (row.campaign_id) {
      clkMap.set(row.campaign_id, (clkMap.get(row.campaign_id) ?? 0) + 1);
    }
  }

  const campaigns = (campaignsRes.data ?? []).map((c) => {
    const impressions = impMap.get(c.id) ?? 0;
    const clicks = clkMap.get(c.id) ?? 0;
    return {
      ...c,
      metrics: {
        impressions,
        clicks,
        ctrPercent: computeCtrPercent(clicks, impressions),
      },
    };
  });

  // Real daily activity chart series (discovery events + payments)
  const dayMap = new Map<string, { events: number; revenueCents: number }>();
  for (const ev of eventsRes.data ?? []) {
    const d = String(ev.created_at).slice(0, 10);
    const cur = dayMap.get(d) ?? { events: 0, revenueCents: 0 };
    cur.events += 1;
    dayMap.set(d, cur);
  }
  if (canFinance) {
    for (const p of succeededPayments) {
      const d = String(p.created_at).slice(0, 10);
      const cur = dayMap.get(d) ?? { events: 0, revenueCents: 0 };
      cur.revenueCents += p.amount_cents ?? 0;
      dayMap.set(d, cur);
    }
  }
  const chartSeries = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([date, stats]) => ({ date, ...stats }));

  return NextResponse.json({
    adminRole: session.adminRole,
    permissions: Array.from(
      ADMIN_ROLE_PERMISSIONS[session.adminRole ?? "super_admin"]
    ),
    range,
    kpis: {
      totalCustomers: customersCountRes.count ?? 0,
      totalBrands: brandsCountRes.count ?? 0,
      verifiedBrands: verifiedBrandsCountRes.count ?? 0,
      pendingApprovals: (pendingBrandsRes.data ?? []).length,
      totalProducts: productsCountRes.count ?? 0,
      activeAdvertisements: activeAdsCountRes.count ?? 0,
      activeSubscriptions: activeSubsCountRes.count ?? 0,
      totalRevenueCents: canFinance ? totalRevenueCents : null,
    },
    chartSeries,
    pendingBrands: pendingBrandsRes.data ?? [],
    pendingVerifications: verifRes.data ?? [],
    pendingProducts: pendingProductsRes.data ?? [],
    pendingAds: (adsRes.data ?? []).filter(
      (a) => a.approval_status === "pending" || a.approval_status === "under_review"
    ),
    allAds: adsRes.data ?? [],
    campaigns,
    pricingConfigs:
      pricingRes.data && pricingRes.data.length > 0
        ? pricingRes.data
        : DEFAULT_AD_PRICING,
    advertisingRevenueCents,
    refundedRevenueCents,
    users: usersRes.data ?? [],
    payments,
  });
}
