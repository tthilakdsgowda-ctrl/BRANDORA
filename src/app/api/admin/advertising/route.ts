import { NextResponse } from "next/server";
import {
  ADMIN_ROLE_PERMISSIONS,
  checkAdminRateLimit,
  requireAdminPermission,
  writeAdminAuditLog,
} from "@/lib/admin/rbac";
import { computeCtrPercent, DEFAULT_AD_PRICING } from "@/lib/advertising/config";
import { dispatchNotification } from "@/lib/brand/serverHelpers";

/**
 * GET /api/admin/advertising
 * Central Admin Advertising Control Center dataset:
 * - Advertisers & applications
 * - Campaigns with creative previews & spend/remaining budgets
 * - Placements & pricing rules
 * - Traffic anomalies queue
 * - Payments & refunds
 * - Advertiser complaints & disputes
 * - Privacy & moderation policy settings
 * - Advertising audit logs
 */
export async function GET() {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "dashboard.read"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  const canFinance = ADMIN_ROLE_PERMISSIONS[
    session.adminRole ?? "super_admin"
  ].has("financials.read");

  const [
    advertisersRes,
    campaignsRes,
    pricingRes,
    anomaliesRes,
    complaintsRes,
    privacyRes,
    paymentsRes,
    impRes,
    clkRes,
    convRes,
    auditRes,
  ] = await Promise.all([
    supabase
      .from("advertiser_accounts")
      .select("*, profiles!advertiser_accounts_user_id_fkey(email, full_name)")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("campaigns")
      .select(
        "*, brands(id, name, slug), advertiser_accounts(company_name, status), advertisements(*)"
      )
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("ad_pricing_configs")
      .select("*")
      .order("sort_order", { ascending: true }),
    supabase
      .from("ad_traffic_anomalies")
      .select("*, campaigns(name)")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("ad_complaints")
      .select("*, profiles!ad_complaints_advertiser_user_id_fkey(email, full_name), campaigns(name)")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("ad_privacy_settings").select("*").limit(1).maybeSingle(),
    canFinance
      ? supabase
          .from("payments")
          .select(
            "id, campaign_id, user_id, amount_cents, refunded_amount_cents, currency, status, provider, invoice_number, refund_reason, paid_at, created_at, campaigns(name), profiles(email)"
          )
          .eq("payment_type", "advertising")
          .order("created_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    supabase.from("impressions").select("campaign_id"),
    supabase
      .from("clicks")
      .select("campaign_id")
      .eq("target_type", "advertisement"),
    supabase.from("ad_conversion_events").select("campaign_id"),
    supabase
      .from("audit_logs")
      .select("*")
      .or("action.ilike.%advertising%,action.ilike.%campaign%,entity_type.eq.advertiser_accounts,entity_type.eq.ad_pricing_configs")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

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

  const campaigns = (campaignsRes.data ?? []).map((c) => {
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

  const payments = (paymentsRes.data ?? []) as {
    amount_cents?: number;
    refunded_amount_cents?: number;
    status?: string;
  }[];

  const grossAdRevenueCents = canFinance
    ? payments
        .filter((p) => p.status === "succeeded")
        .reduce((acc, p) => acc + (p.amount_cents ?? 0), 0)
    : 0;
  const refundedAdCents = canFinance
    ? payments
        .filter((p) => p.status === "refunded")
        .reduce((acc, p) => acc + (p.refunded_amount_cents || p.amount_cents || 0), 0)
    : 0;

  return NextResponse.json({
    kpis: {
      totalAdvertisers: (advertisersRes.data ?? []).length,
      pendingAdvertisers: (advertisersRes.data ?? []).filter((a) =>
        ["pending", "under_review"].includes(a.status)
      ).length,
      activeCampaigns: campaigns.filter((c) => c.campaign_status === "active").length,
      pendingCampaigns: campaigns.filter((c) =>
        ["pending_review", "under_review", "pending_payment"].includes(c.campaign_status)
      ).length,
      openComplaints: (complaintsRes.data ?? []).filter((c) => c.status === "open").length,
      flaggedAnomalies: (anomaliesRes.data ?? []).filter((a) => !a.resolved).length,
      grossAdRevenueCents,
      refundedAdCents,
    },
    advertisers: advertisersRes.data ?? [],
    campaigns,
    placements:
      pricingRes.data && pricingRes.data.length > 0
        ? pricingRes.data
        : DEFAULT_AD_PRICING,
    anomalies: anomaliesRes.data ?? [],
    complaints: complaintsRes.data ?? [],
    privacySettings: privacyRes.data ?? null,
    payments: paymentsRes.data ?? [],
    auditLogs: auditRes.data ?? [],
  });
}

/**
 * PATCH /api/admin/advertising
 * Performs moderation, budget adjustment, advertiser status updates, complaint resolution & privacy settings.
 */
export async function PATCH(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const target = String(body.target ?? "");
  const permission =
    target === "privacy_settings"
      ? "pricing.manage"
      : target === "campaign_budget"
      ? "ads.moderate"
      : "ads.moderate";

  const { errorResponse, session, supabase } = await requireAdminPermission(permission);
  if (errorResponse || !session || !supabase) return errorResponse!;

  if (!checkAdminRateLimit(session.userId, "admin_advertising", 90).allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again shortly." },
      { status: 429 }
    );
  }

  if (target === "advertiser") {
    const id = String(body.id ?? "").trim();
    const status = String(body.status ?? "").trim();
    const reason = typeof body.reason === "string" ? body.reason.trim() : null;

    if (!["approved", "rejected", "suspended", "restricted", "under_review"].includes(status)) {
      return NextResponse.json({ error: "Invalid advertiser status." }, { status: 400 });
    }
    if (["rejected", "suspended", "restricted"].includes(status) && (!reason || reason.length < 3)) {
      return NextResponse.json(
        { error: "A descriptive reason (min 3 chars) is required for reject/suspend/restrict." },
        { status: 400 }
      );
    }

    const { data: before } = await supabase
      .from("advertiser_accounts")
      .select("*")
      .eq("id", id)
      .single();
    if (!before) {
      return NextResponse.json({ error: "Advertiser account not found." }, { status: 404 });
    }

    const { data: updated, error } = await supabase
      .from("advertiser_accounts")
      .update({
        status,
        moderation_reason: reason,
        reviewed_by: session.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single();

    if (error || !updated) {
      return NextResponse.json(
        { error: error?.message ?? "Failed to update advertiser status." },
        { status: 400 }
      );
    }

    // If suspended/restricted, pause active campaigns
    if (["suspended", "restricted"].includes(status)) {
      const { data: advCampaigns } = await supabase
        .from("campaigns")
        .select("id")
        .eq("advertiser_id", before.user_id)
        .in("campaign_status", ["active", "scheduled"]);
      for (const c of advCampaigns ?? []) {
        await supabase.from("campaigns").update({ campaign_status: "paused" }).eq("id", c.id);
        await supabase.from("advertisements").update({ is_paused: true }).eq("campaign_id", c.id);
      }
    }

    await writeAdminAuditLog({
      actorId: session.userId,
      action: `advertising.advertiser_${status}`,
      entityType: "advertiser_accounts",
      entityId: id,
      previousValue: { status: before.status },
      newValue: { status },
      reason,
    });

    await dispatchNotification({
      userId: before.user_id,
      type: "advertising_approval",
      title: `Advertiser account status: ${status.replace("_", " ")}`,
      message: reason || `Your advertiser account status is now ${status}.`,
      linkUrl: "/dashboard/advertising",
    });

    return NextResponse.json({ advertiser: updated });
  }

  if (target === "campaign_budget" || target === "terminate_campaign") {
    const id = String(body.id ?? "").trim();
    const { data: camp } = await supabase
      .from("campaigns")
      .select("*")
      .eq("id", id)
      .single();
    if (!camp) {
      return NextResponse.json({ error: "Campaign not found." }, { status: 404 });
    }

    if (target === "terminate_campaign") {
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (reason.length < 3) {
        return NextResponse.json(
          { error: "Reason (min 3 chars) is required to terminate a campaign." },
          { status: 400 }
        );
      }
      const { data: updated, error } = await supabase
        .from("campaigns")
        .update({
          campaign_status: "cancelled",
          rejection_reason: reason,
          ended_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()
        .single();
      if (error || !updated) {
        return NextResponse.json({ error: error?.message ?? "Failed to terminate." }, { status: 400 });
      }
      await supabase.from("advertisements").update({ is_paused: true }).eq("campaign_id", id);

      await writeAdminAuditLog({
        actorId: session.userId,
        brandId: camp.brand_id,
        action: "advertising.campaign_terminated",
        entityType: "campaign",
        entityId: id,
        previousValue: { campaign_status: camp.campaign_status },
        newValue: { campaign_status: "cancelled" },
        reason,
      });

      await dispatchNotification({
        userId: camp.advertiser_id,
        type: "advertising_approval",
        title: `Campaign "${camp.name}" terminated`,
        message: reason,
        linkUrl: "/dashboard/advertising",
      });

      return NextResponse.json({ campaign: updated });
    }

    const budgetCents = Math.round(Number(body.budgetCents ?? 0));
    if (!Number.isFinite(budgetCents) || budgetCents < 3000) {
      return NextResponse.json(
        { error: "Budget must be at least 3000 cents ($30)." },
        { status: 400 }
      );
    }

    const { data: updated, error } = await supabase
      .from("campaigns")
      .update({ budget_cents: budgetCents })
      .eq("id", id)
      .select()
      .single();

    if (error || !updated) {
      return NextResponse.json(
        { error: error?.message ?? "Failed to update campaign budget." },
        { status: 400 }
      );
    }

    await writeAdminAuditLog({
      actorId: session.userId,
      brandId: camp.brand_id,
      action: "advertising.budget_adjusted",
      entityType: "campaign",
      entityId: id,
      previousValue: { budget_cents: camp.budget_cents },
      newValue: { budget_cents: budgetCents },
      reason: typeof body.reason === "string" ? body.reason : null,
    });

    return NextResponse.json({ campaign: updated });
  }

  if (target === "complaint") {
    const id = String(body.id ?? "").trim();
    const status = String(body.status ?? "").trim();
    const resolutionNotes =
      typeof body.resolutionNotes === "string" ? body.resolutionNotes.trim() : null;
    if (!["open", "investigating", "resolved", "dismissed"].includes(status)) {
      return NextResponse.json({ error: "Invalid complaint status." }, { status: 400 });
    }

    const { data: updated, error } = await supabase
      .from("ad_complaints")
      .update({
        status,
        resolution_notes: resolutionNotes,
        resolved_by: ["resolved", "dismissed"].includes(status) ? session.userId : null,
        resolved_at: ["resolved", "dismissed"].includes(status)
          ? new Date().toISOString()
          : null,
      })
      .eq("id", id)
      .select()
      .single();

    if (error || !updated) {
      return NextResponse.json(
        { error: error?.message ?? "Complaint update failed." },
        { status: 400 }
      );
    }

    await writeAdminAuditLog({
      actorId: session.userId,
      action: `advertising.complaint_${status}`,
      entityType: "ad_complaints",
      entityId: id,
      newValue: { status, resolutionNotes },
    });

    return NextResponse.json({ complaint: updated });
  }

  if (target === "anomaly") {
    const id = String(body.id ?? "").trim();
    const resolved = body.resolved === true;
    const { data, error } = await supabase
      .from("ad_traffic_anomalies")
      .update({ resolved })
      .eq("id", id)
      .select()
      .single();
    if (error || !data) {
      return NextResponse.json({ error: error?.message ?? "Update failed." }, { status: 400 });
    }
    return NextResponse.json({ anomaly: data });
  }

  if (target === "privacy_settings") {
    const retentionDays = Math.max(30, Math.min(1825, Math.round(Number(body.retentionDays ?? 180))));
    const requireConsent = body.requireTrackingConsent !== false;
    const moderationSlaHours = Math.max(1, Math.round(Number(body.moderationSlaHours ?? 24)));
    const prohibitedCategories =
      typeof body.prohibitedCategories === "string" ? body.prohibitedCategories.trim() : undefined;

    const { data: current } = await supabase
      .from("ad_privacy_settings")
      .select("id")
      .limit(1)
      .maybeSingle();

    const payload: Record<string, unknown> = {
      retention_days: retentionDays,
      require_tracking_consent: requireConsent,
      moderation_sla_hours: moderationSlaHours,
      updated_by: session.userId,
      updated_at: new Date().toISOString(),
    };
    if (prohibitedCategories !== undefined) {
      payload.prohibited_categories = prohibitedCategories;
    }

    const { data, error } = current
      ? await supabase.from("ad_privacy_settings").update(payload).eq("id", current.id).select().single()
      : await supabase.from("ad_privacy_settings").insert(payload).select().single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message ?? "Failed to save privacy settings." }, { status: 400 });
    }

    await writeAdminAuditLog({
      actorId: session.userId,
      action: "advertising.privacy_updated",
      entityType: "ad_privacy_settings",
      entityId: data.id,
      newValue: payload,
    });

    return NextResponse.json({ privacySettings: data });
  }

  return NextResponse.json({ error: "Unsupported admin advertising target." }, { status: 400 });
}
