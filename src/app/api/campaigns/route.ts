import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, supabaseNotConfiguredResponse } from "@/lib/auth/session";
import {
  calculateCampaignPricing,
  computeCtrPercent,
  DEFAULT_AD_PRICING,
  isValidAdDestinationUrl,
  type AdFormatKey,
  type AdPricingConfig,
} from "@/lib/advertising/config";
import { dispatchNotification, recordAuditLog } from "@/lib/brand/serverHelpers";

const VALID_PLACEMENTS = new Set([
  "homepage",
  "category",
  "brand",
  "product",
  "search",
]);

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

  let query = supabase
    .from("campaigns")
    .select(
      "*, brands(id, name, slug, approval_status), advertisements(*), payments(id, amount_cents, currency, status, invoice_number, paid_at, refunded_at, created_at)"
    )
    .order("created_at", { ascending: false });

  if (session.role !== "admin") {
    query = query.eq("advertiser_id", session.userId);
  }
  if (brandId) {
    query = query.eq("brand_id", brandId);
  }

  const { data: campaigns, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const rows = campaigns ?? [];
  const campaignIds = rows.map((c) => c.id);

  // Aggregate real impression & click counts per campaign (never fabricated)
  const [impRes, clkRes] =
    campaignIds.length > 0
      ? await Promise.all([
          supabase
            .from("impressions")
            .select("campaign_id")
            .in("campaign_id", campaignIds),
          supabase
            .from("clicks")
            .select("campaign_id")
            .in("campaign_id", campaignIds)
            .eq("target_type", "advertisement"),
        ])
      : [{ data: [] }, { data: [] }];

  const impMap = new Map<string, number>();
  for (const r of impRes.data ?? []) {
    impMap.set(r.campaign_id, (impMap.get(r.campaign_id) ?? 0) + 1);
  }
  const clkMap = new Map<string, number>();
  for (const r of clkRes.data ?? []) {
    if (r.campaign_id) {
      clkMap.set(r.campaign_id, (clkMap.get(r.campaign_id) ?? 0) + 1);
    }
  }

  const enriched = rows.map((c) => {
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

  return NextResponse.json({ campaigns: enriched });
}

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

  const brandId = String(body.brandId ?? "").trim();
  const name = String(body.name ?? "").trim();
  const formatKey = String(body.formatKey ?? body.format ?? "featured_brand") as AdFormatKey;
  const placement = String(body.placement ?? "");
  const startDate = String(body.startDate ?? "");
  const endDate = String(body.endDate ?? "");
  const headline = String(body.headline ?? name).trim();
  const description = String(body.description ?? "").trim();
  const targetUrl = String(body.targetUrl ?? "").trim();
  const creativeUrl =
    typeof body.creativeUrl === "string" && body.creativeUrl.trim()
      ? body.creativeUrl.trim()
      : null;
  const ctaLabel =
    typeof body.ctaLabel === "string" && body.ctaLabel.trim()
      ? body.ctaLabel.trim().slice(0, 40)
      : "Visit Official Site";
  const targetCategoryId =
    typeof body.targetCategoryId === "string" && body.targetCategoryId
      ? body.targetCategoryId
      : null;
  const targetProductId =
    typeof body.targetProductId === "string" && body.targetProductId
      ? body.targetProductId
      : null;
  const policyAccepted = body.policyAccepted === true;
  const saveAsDraft = body.saveAsDraft === true;
  const customBudgetDollars =
    body.budgetUsd !== undefined ? Number(body.budgetUsd) : undefined;

  if (!brandId || name.length < 2) {
    return NextResponse.json(
      { error: "brandId and campaign name (min 2 chars) are required." },
      { status: 400 }
    );
  }
  if (headline.length < 2) {
    return NextResponse.json(
      { error: "Advertisement headline must be at least 2 characters." },
      { status: 400 }
    );
  }
  if (!policyAccepted) {
    return NextResponse.json(
      { error: "You must accept BRANDORA Advertising Policies before creating a campaign." },
      { status: 400 }
    );
  }
  if (!startDate || !endDate) {
    return NextResponse.json(
      { error: "Start date and end date are required." },
      { status: 400 }
    );
  }
  const startMs = new Date(startDate).getTime();
  const endMs = new Date(endDate).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return NextResponse.json(
      { error: "End date must be after start date." },
      { status: 400 }
    );
  }
  if (!isValidAdDestinationUrl(targetUrl)) {
    return NextResponse.json(
      { error: "Valid public destination URL (https://...) is required." },
      { status: 400 }
    );
  }

  // Verify brand ownership
  const { data: brand } = await supabase
    .from("brands")
    .select("id, owner_id, name, approval_status")
    .eq("id", brandId)
    .single();

  if (!brand || (brand.owner_id !== session.userId && session.role !== "admin")) {
    return NextResponse.json(
      { error: "Forbidden: you do not own this brand." },
      { status: 403 }
    );
  }

  // Load authoritative pricing configuration server-side (never trust client price)
  const { data: dbPricing } = await supabase
    .from("ad_pricing_configs")
    .select("*")
    .eq("format_key", formatKey)
    .maybeSingle();

  const fallbackConfig = DEFAULT_AD_PRICING.find(
    (p) => p.format_key === formatKey
  );
  const pricingConfig = (dbPricing ?? fallbackConfig) as AdPricingConfig | undefined;

  if (!pricingConfig || !pricingConfig.is_active) {
    return NextResponse.json(
      { error: "Selected advertising format is unavailable or inactive." },
      { status: 400 }
    );
  }

  const resolvedPlacement = VALID_PLACEMENTS.has(placement)
    ? placement
    : pricingConfig.placement;

  if (
    pricingConfig.is_custom &&
    customBudgetDollars !== undefined &&
    (!Number.isFinite(customBudgetDollars) ||
      customBudgetDollars * 100 < pricingConfig.base_price_cents)
  ) {
    return NextResponse.json(
      {
        error: `Custom campaigns start at $${(pricingConfig.base_price_cents / 100).toFixed(0)}.`,
      },
      { status: 400 }
    );
  }

  const pricing = calculateCampaignPricing({
    config: pricingConfig,
    startDate,
    endDate,
    customBudgetDollars,
  });

  const initialStatus = saveAsDraft ? "draft" : "pending_payment";

  const { data: campaign, error: campError } = await supabase
    .from("campaigns")
    .insert({
      brand_id: brandId,
      advertiser_id: session.userId,
      name,
      format_key: pricingConfig.format_key,
      budget_cents: pricing.totalCents,
      currency: pricingConfig.currency,
      start_date: new Date(startMs).toISOString(),
      end_date: new Date(endMs).toISOString(),
      campaign_status: initialStatus,
      approval_status: "pending",
      payment_status: "unpaid",
      policy_accepted: true,
    })
    .select()
    .single();

  if (campError || !campaign) {
    return NextResponse.json(
      { error: campError?.message ?? "Failed to create campaign." },
      { status: 400 }
    );
  }

  const { data: ad, error: adError } = await supabase
    .from("advertisements")
    .insert({
      campaign_id: campaign.id,
      brand_id: brandId,
      format: pricingConfig.format_key,
      placement: resolvedPlacement,
      target_category_id: targetCategoryId,
      target_product_id: targetProductId,
      headline,
      description,
      cta_label: ctaLabel,
      creative_url: creativeUrl,
      target_url: targetUrl,
      is_sponsored: true,
      approval_status: "pending",
      is_paused: false,
    })
    .select()
    .single();

  if (adError) {
    return NextResponse.json({ error: adError.message }, { status: 400 });
  }

  await recordAuditLog(supabase, {
    brandId,
    action: "campaign.created",
    entityType: "campaign",
    entityId: campaign.id,
    metadata: {
      formatKey: pricingConfig.format_key,
      placement: resolvedPlacement,
      budgetCents: pricing.totalCents,
      currency: pricingConfig.currency,
      status: initialStatus,
    },
  });

  await dispatchNotification({
    userId: brand.owner_id,
    type: "advertising_approval",
    title: `Campaign "${name}" created`,
    message: saveAsDraft
      ? "Saved as draft. Complete checkout and pass moderation to launch."
      : "Campaign saved as Pending Payment. Complete Stripe checkout to enter review.",
    linkUrl: "/dashboard/advertising",
  });

  return NextResponse.json(
    {
      campaign,
      advertisement: ad,
      pricingSummary: pricing,
    },
    { status: 201 }
  );
}
