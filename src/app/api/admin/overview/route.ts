import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { computeCtrPercent, DEFAULT_AD_PRICING } from "@/lib/advertising/config";

export async function GET() {
  const { errorResponse, session } = await requireRole(["admin"]);
  if (errorResponse || !session) return errorResponse;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return supabaseNotConfiguredResponse();

  const [
    brandsRes,
    verifRes,
    productsRes,
    adsRes,
    campaignsRes,
    pricingRes,
    usersRes,
    paymentsRes,
    impRes,
    clkRes,
  ] = await Promise.all([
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
    supabase
      .from("products")
      .select("id, title, slug, price_cents, currency, listing_status, brands(name)")
      .eq("listing_status", "pending")
      .order("created_at", { ascending: false }),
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
      .select("id, email, full_name, role, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("payments")
      .select(
        "id, campaign_id, amount_cents, refunded_amount_cents, currency, payment_type, status, provider, invoice_number, refund_reason, created_at, profiles(email), campaigns(name)"
      )
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("impressions").select("campaign_id"),
    supabase
      .from("clicks")
      .select("campaign_id")
      .eq("target_type", "advertisement"),
  ]);

  const payments = paymentsRes.data ?? [];
  const adPayments = payments.filter((p) => p.payment_type === "advertising");
  const advertisingRevenueCents = adPayments
    .filter((p) => p.status === "succeeded")
    .reduce((acc, p) => acc + (p.amount_cents ?? 0), 0);
  const refundedRevenueCents = adPayments
    .filter((p) => p.status === "refunded")
    .reduce(
      (acc, p) => acc + (p.refunded_amount_cents || p.amount_cents || 0),
      0
    );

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

  const advertiserAccounts = (usersRes.data ?? []).filter(
    (u) => u.role === "brand_owner" || u.role === "admin"
  );

  return NextResponse.json({
    pendingBrands: brandsRes.data ?? [],
    pendingVerifications: verifRes.data ?? [],
    pendingProducts: productsRes.data ?? [],
    pendingAds: (adsRes.data ?? []).filter((a) => a.approval_status === "pending" || a.approval_status === "under_review"),
    allAds: adsRes.data ?? [],
    campaigns,
    pricingConfigs:
      pricingRes.data && pricingRes.data.length > 0
        ? pricingRes.data
        : DEFAULT_AD_PRICING,
    advertisingRevenueCents,
    refundedRevenueCents,
    advertiserAccounts,
    users: usersRes.data ?? [],
    payments,
  });
}
