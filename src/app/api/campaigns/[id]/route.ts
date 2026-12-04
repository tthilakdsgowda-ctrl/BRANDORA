import { NextResponse } from "next/server";
import { requireAdvertiserAccess } from "@/lib/advertising/auth";
import {
  calculateCampaignPricing,
  computeCtrPercent,
  DEFAULT_AD_PRICING,
  isValidAdDestinationUrl,
  type AdPricingConfig,
} from "@/lib/advertising/config";
import { recordAuditLog } from "@/lib/brand/serverHelpers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse, context: advCtx } = await requireAdvertiserAccess();
  if (errorResponse || !advCtx) return errorResponse!;
  const { session, supabase } = advCtx;

  const { id } = await context.params;

  const { data: campaign, error } = await supabase
    .from("campaigns")
    .select("*, brands(id, owner_id, name, slug), advertisements(*), payments(*)")
    .eq("id", id)
    .single();

  if (error || !campaign) {
    return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  }

  const brandRel = campaign.brands as unknown as { owner_id?: string } | null;
  if (
    campaign.advertiser_id !== session.userId &&
    brandRel?.owner_id !== session.userId &&
    session.role !== "admin"
  ) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const [{ count: impressions }, { count: clicks }, { count: conversions }] =
    await Promise.all([
      supabase
        .from("impressions")
        .select("id", { count: "exact", head: true })
        .eq("campaign_id", id),
      supabase
        .from("clicks")
        .select("id", { count: "exact", head: true })
        .eq("campaign_id", id)
        .eq("target_type", "advertisement"),
      supabase
        .from("ad_conversion_events")
        .select("id", { count: "exact", head: true })
        .eq("campaign_id", id),
    ]);

  const imp = impressions ?? 0;
  const clk = clicks ?? 0;

  return NextResponse.json({
    campaign,
    metrics: {
      impressions: imp,
      clicks: clk,
      conversions: conversions ?? 0,
      ctrPercent: computeCtrPercent(clk, imp),
      remainingBudgetCents: Math.max(0, (campaign.budget_cents ?? 0) - (campaign.spent_cents ?? 0)),
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse, context: advCtx } = await requireAdvertiserAccess();
  if (errorResponse || !advCtx) return errorResponse!;
  const { session, supabase } = advCtx;

  const { id } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { data: existing } = await supabase
    .from("campaigns")
    .select("*, brands(id, owner_id), advertisements(*)")
    .eq("id", id)
    .single();

  if (!existing) {
    return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  }

  const brandRel = existing.brands as unknown as { owner_id?: string } | null;
  if (
    existing.advertiser_id !== session.userId &&
    brandRel?.owner_id !== session.userId &&
    session.role !== "admin"
  ) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const action = typeof body.action === "string" ? body.action : "edit";

  if (action === "submit_review") {
    const nextStatus = existing.payment_status === "confirmed" ? "under_review" : "pending_review";
    const { data: updated, error } = await supabase
      .from("campaigns")
      .update({
        campaign_status: nextStatus,
        submitted_for_review_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ campaign: updated });
  }

  if (action === "pause") {
    const { data: updated, error } = await supabase
      .from("campaigns")
      .update({ campaign_status: "paused" })
      .eq("id", id)
      .select()
      .single();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    await supabase.from("advertisements").update({ is_paused: true }).eq("campaign_id", id);

    await recordAuditLog(supabase, {
      brandId: existing.brand_id ?? undefined,
      action: "campaign.paused",
      entityType: "campaign",
      entityId: id,
    });
    return NextResponse.json({ campaign: updated });
  }

  if (action === "resume") {
    if (existing.payment_status !== "confirmed" || existing.approval_status !== "approved") {
      return NextResponse.json(
        {
          error:
            "Campaign can only become active after payment confirmation and admin approval.",
        },
        { status: 403 }
      );
    }
    if (new Date(existing.end_date).getTime() <= Date.now()) {
      return NextResponse.json(
        { error: "Campaign end date has passed. Renew the campaign to run again." },
        { status: 400 }
      );
    }
    if ((existing.spent_cents ?? 0) >= (existing.budget_cents ?? 0)) {
      return NextResponse.json(
        { error: "Campaign budget is exhausted. Renew or raise budget to resume." },
        { status: 400 }
      );
    }

    const nextStatus = new Date(existing.start_date).getTime() > Date.now() ? "scheduled" : "active";

    const { data: updated, error } = await supabase
      .from("campaigns")
      .update({ campaign_status: nextStatus })
      .eq("id", id)
      .select()
      .single();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    await supabase.from("advertisements").update({ is_paused: false }).eq("campaign_id", id);

    await recordAuditLog(supabase, {
      brandId: existing.brand_id ?? undefined,
      action: "campaign.resumed",
      entityType: "campaign",
      entityId: id,
    });
    return NextResponse.json({ campaign: updated });
  }

  if (action === "end") {
    const nextStatus = existing.payment_status === "confirmed" ? "completed" : "cancelled";
    const { data: updated, error } = await supabase
      .from("campaigns")
      .update({ campaign_status: nextStatus, ended_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await supabase.from("advertisements").update({ is_paused: true }).eq("campaign_id", id);

    await recordAuditLog(supabase, {
      brandId: existing.brand_id ?? undefined,
      action: "campaign.ended",
      entityType: "campaign",
      entityId: id,
    });
    return NextResponse.json({ campaign: updated });
  }

  if (action === "renew") {
    const startDate = String(body.startDate ?? new Date().toISOString());
    const endDate = String(body.endDate ?? new Date(Date.now() + 30 * 86400 * 1000).toISOString());
    const startMs = new Date(startDate).getTime();
    const endMs = new Date(endDate).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      return NextResponse.json(
        { error: "Renewal end date must be after start date." },
        { status: 400 }
      );
    }

    const { data: dbPricing } = await supabase
      .from("ad_pricing_configs")
      .select("*")
      .eq("format_key", existing.format_key)
      .maybeSingle();

    const fallback = DEFAULT_AD_PRICING.find((p) => p.format_key === existing.format_key);
    const pricingConfig = (dbPricing ?? fallback) as AdPricingConfig;
    const pricing = calculateCampaignPricing({
      config: pricingConfig,
      startDate,
      endDate,
      customBudgetDollars: Math.round(existing.budget_cents / 100),
      country: existing.target_country,
    });

    const leadAd = Array.isArray(existing.advertisements) ? existing.advertisements[0] : null;

    const { data: renewedCampaign, error: renewErr } = await supabase
      .from("campaigns")
      .insert({
        brand_id: existing.brand_id,
        advertiser_account_id: existing.advertiser_account_id ?? null,
        advertiser_id: session.userId,
        name: `${existing.name} (Renewal)`,
        description: existing.description ?? "",
        format_key: existing.format_key,
        pricing_model: pricing.pricingModel,
        unit_price_cents: pricing.unitPriceCents,
        budget_cents: pricing.totalCents,
        currency: pricingConfig.currency,
        start_date: new Date(startMs).toISOString(),
        end_date: new Date(endMs).toISOString(),
        audience_targeting: existing.audience_targeting ?? {},
        target_country: existing.target_country ?? null,
        frequency_cap_per_session: existing.frequency_cap_per_session ?? 3,
        campaign_status: "pending_payment",
        approval_status: "pending",
        payment_status: "unpaid",
        policy_accepted: true,
        renewed_from_campaign_id: existing.id,
      })
      .select()
      .single();

    if (renewErr || !renewedCampaign) {
      return NextResponse.json(
        { error: renewErr?.message ?? "Renewal failed." },
        { status: 400 }
      );
    }

    if (leadAd) {
      await supabase.from("advertisements").insert({
        campaign_id: renewedCampaign.id,
        brand_id: existing.brand_id,
        format: leadAd.format,
        placement: leadAd.placement,
        target_category_id: leadAd.target_category_id,
        target_product_id: leadAd.target_product_id,
        target_country: leadAd.target_country,
        headline: leadAd.headline,
        description: leadAd.description ?? "",
        cta_label: leadAd.cta_label ?? "Visit Official Site",
        creative_url: leadAd.creative_url,
        target_url: leadAd.target_url,
        is_sponsored: true,
        approval_status: "pending",
      });
    }

    await recordAuditLog(supabase, {
      brandId: existing.brand_id ?? undefined,
      action: "campaign.renewed",
      entityType: "campaign",
      entityId: renewedCampaign.id,
      metadata: { renewedFrom: existing.id },
    });

    return NextResponse.json({ campaign: renewedCampaign }, { status: 201 });
  }

  // Edit campaign details / creative / targeting
  const campaignUpdates: Record<string, unknown> = {};
  const adUpdates: Record<string, unknown> = {};

  if (typeof body.name === "string" && body.name.trim().length >= 2) {
    campaignUpdates.name = body.name.trim();
  }
  if (typeof body.description === "string") {
    campaignUpdates.description = body.description.trim();
    adUpdates.description = body.description.trim();
  }
  if (typeof body.targetCountry === "string") {
    campaignUpdates.target_country = body.targetCountry.trim() || null;
    adUpdates.target_country = body.targetCountry.trim() || null;
  }
  if (body.audienceTargeting && typeof body.audienceTargeting === "object") {
    campaignUpdates.audience_targeting = body.audienceTargeting;
  }
  if (typeof body.headline === "string" && body.headline.trim().length >= 2) {
    adUpdates.headline = body.headline.trim();
  }
  if (typeof body.ctaLabel === "string" && body.ctaLabel.trim()) {
    adUpdates.cta_label = body.ctaLabel.trim().slice(0, 40);
  }
  if (typeof body.creativeUrl === "string") {
    adUpdates.creative_url = body.creativeUrl.trim() || null;
  }
  if (typeof body.targetUrl === "string" && body.targetUrl.trim()) {
    if (!isValidAdDestinationUrl(body.targetUrl)) {
      return NextResponse.json({ error: "Invalid destination URL." }, { status: 400 });
    }
    adUpdates.target_url = body.targetUrl.trim();
  }
  if (typeof body.placement === "string") {
    adUpdates.placement = body.placement;
  }

  if (
    (adUpdates.headline || adUpdates.target_url || adUpdates.creative_url) &&
    existing.approval_status === "approved"
  ) {
    campaignUpdates.approval_status = "pending";
    campaignUpdates.campaign_status =
      existing.payment_status === "confirmed" ? "under_review" : "pending_payment";
    adUpdates.approval_status = "pending";
  }

  if (Object.keys(campaignUpdates).length > 0) {
    const { error: cErr } = await supabase.from("campaigns").update(campaignUpdates).eq("id", id);
    if (cErr) return NextResponse.json({ error: cErr.message }, { status: 400 });
  }
  if (Object.keys(adUpdates).length > 0) {
    const { error: aErr } = await supabase.from("advertisements").update(adUpdates).eq("campaign_id", id);
    if (aErr) return NextResponse.json({ error: aErr.message }, { status: 400 });
  }

  await recordAuditLog(supabase, {
    brandId: existing.brand_id ?? undefined,
    action: "campaign.edited",
    entityType: "campaign",
    entityId: id,
  });

  const { data: fresh } = await supabase
    .from("campaigns")
    .select("*, brands(id, name, slug), advertisements(*)")
    .eq("id", id)
    .single();

  return NextResponse.json({ campaign: fresh });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse, context: advCtx } = await requireAdvertiserAccess();
  if (errorResponse || !advCtx) return errorResponse!;
  const { session, supabase } = advCtx;

  const { id } = await context.params;
  const { data: existing } = await supabase
    .from("campaigns")
    .select("id, brand_id, advertiser_id, payment_status")
    .eq("id", id)
    .single();

  if (!existing) {
    return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
  }
  if (existing.advertiser_id !== session.userId && session.role !== "admin") {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  if (existing.payment_status === "confirmed" && session.role !== "admin") {
    return NextResponse.json(
      { error: "Paid campaigns cannot be deleted; pause or request refund instead." },
      { status: 400 }
    );
  }

  const { error } = await supabase.from("campaigns").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await recordAuditLog(supabase, {
    brandId: existing.brand_id ?? undefined,
    action: "campaign.deleted",
    entityType: "campaign",
    entityId: id,
  });

  return NextResponse.json({ deleted: true });
}
