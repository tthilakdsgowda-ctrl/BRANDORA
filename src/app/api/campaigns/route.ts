import { NextResponse } from "next/server";
import { requireAdvertiserAccess } from "@/lib/advertising/auth";
import {
  calculateCampaignPricing,
  computeCtrPercent,
  DEFAULT_AD_PRICING,
  isValidAdDestinationUrl,
  type AdFormatKey,
  type AdPricingConfig,
  type AudienceTargeting,
} from "@/lib/advertising/config";
import { dispatchNotification, recordAuditLog } from "@/lib/brand/serverHelpers";

const VALID_PLACEMENTS = new Set([
  "homepage",
  "category",
  "brand",
  "product",
  "search",
  "community",
  "country",
  "business_network",
]);

export async function GET(request: Request) {
  const { errorResponse, context } = await requireAdvertiserAccess();
  if (errorResponse || !context) return errorResponse!;
  const { session, supabase } = context;

  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get("brandId");

  let query = supabase
    .from("campaigns")
    .select(
      "*, brands(id, name, slug, approval_status), advertiser_accounts(id, company_name, status), advertisements(*), payments(id, amount_cents, subtotal_cents, tax_cents, currency, status, invoice_number, paid_at, refunded_at, created_at)"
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

  const [impRes, clkRes, convRes] =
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
          supabase
            .from("ad_conversion_events")
            .select("campaign_id")
            .in("campaign_id", campaignIds),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }];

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
  const convMap = new Map<string, number>();
  for (const r of convRes.data ?? []) {
    convMap.set(r.campaign_id, (convMap.get(r.campaign_id) ?? 0) + 1);
  }

  const enriched = rows.map((c) => {
    const impressions = impMap.get(c.id) ?? 0;
    const clicks = clkMap.get(c.id) ?? 0;
    const conversions = convMap.get(c.id) ?? 0;
    const remainingBudgetCents = Math.max(0, (c.budget_cents ?? 0) - (c.spent_cents ?? 0));
    return {
      ...c,
      metrics: {
        impressions,
        clicks,
        conversions,
        ctrPercent: computeCtrPercent(clicks, impressions),
        remainingBudgetCents,
      },
    };
  });

  return NextResponse.json({ campaigns: enriched });
}

export async function POST(request: Request) {
  const { errorResponse, context } = await requireAdvertiserAccess();
  if (errorResponse || !context) return errorResponse!;
  const { session, supabase, advertiserAccount } = context;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const brandId =
    typeof body.brandId === "string" && body.brandId.trim()
      ? body.brandId.trim()
      : null;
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
  const targetCountry =
    typeof body.targetCountry === "string" && body.targetCountry.trim()
      ? body.targetCountry.trim()
      : null;
  const frequencyCap = Math.max(
    1,
    Math.min(50, Math.round(Number(body.frequencyCapPerSession ?? 3)))
  );
  const audienceTargeting: AudienceTargeting =
    body.audienceTargeting && typeof body.audienceTargeting === "object"
      ? (body.audienceTargeting as AudienceTargeting)
      : {};
  const policyAccepted = body.policyAccepted === true;
  const saveAsDraft = body.saveAsDraft === true;
  const submitForReview = body.submitForReview === true;
  const customBudgetDollars =
    body.budgetUsd !== undefined ? Number(body.budgetUsd) : undefined;

  if ((!brandId && advertiserAccount?.status !== "approved" && session.role !== "admin") || name.length < 2) {
    return NextResponse.json(
      { error: "Valid owned brandId (or approved advertiser account) and campaign name (min 2 chars) are required." },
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

  let verifiedBrandId: string | null = null;
  if (brandId) {
    const { data: brand } = await supabase
      .from("brands")
      .select("id, owner_id, name")
      .eq("id", brandId)
      .single();

    if (!brand || (brand.owner_id !== session.userId && session.role !== "admin")) {
      return NextResponse.json(
        { error: "Forbidden: you do not own this brand." },
        { status: 403 }
      );
    }
    verifiedBrandId = brand.id;
  }

  const { data: dbPricing } = await supabase
    .from("ad_pricing_configs")
    .select("*")
    .eq("format_key", formatKey)
    .maybeSingle();

  const fallbackConfig = DEFAULT_AD_PRICING.find((p) => p.format_key === formatKey);
  const pricingConfig = (dbPricing ?? fallbackConfig) as AdPricingConfig | undefined;

  if (!pricingConfig || !pricingConfig.is_active) {
    return NextResponse.json(
      { error: "Selected advertising placement/format is unavailable or inactive." },
      { status: 400 }
    );
  }

  const durationDays = Math.max(1, Math.ceil((endMs - startMs) / 86400000));
  const minDays = pricingConfig.min_duration_days ?? 1;
  const maxDays = pricingConfig.max_duration_days ?? 365;
  if (durationDays < minDays || durationDays > maxDays) {
    return NextResponse.json(
      {
        error: `Campaign duration must be between ${minDays} and ${maxDays} days for this placement.`,
      },
      { status: 400 }
    );
  }

  const resolvedPlacement = VALID_PLACEMENTS.has(placement)
    ? placement
    : pricingConfig.placement;

  const minBudgetCents = Math.max(3000, pricingConfig.min_budget_cents ?? pricingConfig.base_price_cents);
  if (
    customBudgetDollars !== undefined &&
    (pricingConfig.is_custom || pricingConfig.pricing_model !== "flat_rate") &&
    (!Number.isFinite(customBudgetDollars) || customBudgetDollars * 100 < minBudgetCents)
  ) {
    return NextResponse.json(
      {
        error: `Minimum campaign budget is ${(minBudgetCents / 100).toFixed(0)} ${pricingConfig.currency}.`,
      },
      { status: 400 }
    );
  }

  const pricing = calculateCampaignPricing({
    config: pricingConfig,
    startDate,
    endDate,
    customBudgetDollars,
    country: targetCountry,
  });

  const initialStatus = saveAsDraft
    ? "draft"
    : submitForReview
    ? "pending_review"
    : "pending_payment";

  const { data: campaign, error: campError } = await supabase
    .from("campaigns")
    .insert({
      brand_id: verifiedBrandId,
      advertiser_account_id: advertiserAccount?.id ?? null,
      advertiser_id: session.userId,
      name,
      description,
      format_key: pricingConfig.format_key,
      pricing_model: pricing.pricingModel,
      unit_price_cents: pricing.unitPriceCents,
      budget_cents: pricing.totalCents,
      currency: pricingConfig.currency,
      start_date: new Date(startMs).toISOString(),
      end_date: new Date(endMs).toISOString(),
      audience_targeting: audienceTargeting,
      target_country: targetCountry,
      frequency_cap_per_session: frequencyCap,
      campaign_status: initialStatus,
      approval_status: "pending",
      payment_status: "unpaid",
      policy_accepted: true,
      submitted_for_review_at: submitForReview ? new Date().toISOString() : null,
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
      brand_id: verifiedBrandId,
      format: pricingConfig.format_key,
      placement: resolvedPlacement,
      target_category_id: targetCategoryId,
      target_product_id: targetProductId,
      target_country: targetCountry,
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
    brandId: verifiedBrandId ?? undefined,
    action: "campaign.created",
    entityType: "campaign",
    entityId: campaign.id,
    metadata: {
      formatKey: pricingConfig.format_key,
      placement: resolvedPlacement,
      pricingModel: pricing.pricingModel,
      budgetCents: pricing.totalCents,
      currency: pricingConfig.currency,
      status: initialStatus,
    },
  });

  await dispatchNotification({
    userId: session.userId,
    type: "advertising_approval",
    title: `Campaign "${name}" created`,
    message: saveAsDraft
      ? "Saved as draft. Submit for moderation review and complete checkout to activate."
      : submitForReview
      ? "Campaign submitted for review. Complete checkout to allow activation once approved."
      : "Campaign saved as Pending Payment. Complete checkout to enter review.",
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
