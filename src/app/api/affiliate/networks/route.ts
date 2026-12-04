import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";
import { isValidAdDestinationUrl } from "@/lib/advertising/config";
import {
  AFFILIATE_NETWORK_SPECS,
  areNetworkEnvCredentialsPresent,
  type AffiliateNetworkKey,
} from "@/lib/affiliate/networks";

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("dashboard.read");
  if (errorResponse || !supabase) return errorResponse!;

  const [{ data: networks, error }, { data: merchants }, { data: logs }, { data: privacy }] =
    await Promise.all([
      supabase
        .from("affiliate_networks")
        .select("*")
        .order("name", { ascending: true }),
      supabase
        .from("affiliate_merchants")
        .select("*, affiliate_networks(name, network_key), brands(name)")
        .order("name", { ascending: true }),
      supabase
        .from("affiliate_integration_logs")
        .select("*, affiliate_networks(name, network_key)")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase.from("affiliate_privacy_settings").select("*").limit(1).maybeSingle(),
    ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const enrichedNetworks = (networks ?? []).map((n) => {
    const key = n.network_key as AffiliateNetworkKey;
    const spec = AFFILIATE_NETWORK_SPECS[key] ?? null;
    return {
      ...n,
      envCredentialsConfigured: areNetworkEnvCredentialsPresent(key),
      spec,
      capabilities: n.capabilities ?? spec?.capabilities ?? null,
    };
  });

  return NextResponse.json({
    networks: enrichedNetworks,
    merchants: merchants ?? [],
    integrationLogs: logs ?? [],
    privacySettings: privacy ?? null,
  });
}

export async function POST(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "products.moderate"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const networkId = String(body.networkId ?? "").trim();
  const brandId = typeof body.brandId === "string" && body.brandId ? body.brandId : null;
  const externalMerchantId = String(body.externalMerchantId ?? "").trim();
  const name = String(body.name ?? "").trim();
  const domain = String(body.domain ?? "").trim();
  const websiteUrl =
    typeof body.websiteUrl === "string" && body.websiteUrl.trim()
      ? body.websiteUrl.trim()
      : domain.startsWith("http")
      ? domain
      : `https://${domain}`;
  const country = String(body.country ?? "Global").trim() || "Global";
  const affiliateAccountId =
    typeof body.affiliateAccountId === "string" && body.affiliateAccountId.trim()
      ? body.affiliateAccountId.trim()
      : null;
  const supportedCurrencies = Array.isArray(body.supportedCurrencies)
    ? body.supportedCurrencies
        .map((c) => String(c).trim().toUpperCase())
        .filter((c) => c.length === 3)
    : ["USD"];
  const commissionType = body.commissionType === "fixed" ? "fixed" : "percentage";
  const fixedCommissionCents =
    commissionType === "fixed" && body.fixedCommissionCents !== undefined
      ? Math.max(0, Math.round(Number(body.fixedCommissionCents)))
      : null;
  const commissionBps =
    body.defaultCommissionRatePercent !== undefined &&
    body.defaultCommissionRatePercent !== ""
      ? Math.round(Number(body.defaultCommissionRatePercent) * 100)
      : null;
  const commissionNotes = String(body.commissionNotes ?? "").trim();
  const integrationStatus = ["pending", "connected", "paused", "error"].includes(
    String(body.integrationStatus ?? "")
  )
    ? String(body.integrationStatus)
    : "connected";
  const isApproved = Boolean(body.isApproved);

  if (!networkId || !externalMerchantId || name.length < 2 || !domain) {
    return NextResponse.json(
      { error: "networkId, externalMerchantId, name, and domain are required." },
      { status: 400 }
    );
  }
  if (!isValidAdDestinationUrl(websiteUrl)) {
    return NextResponse.json(
      { error: "Valid public merchant websiteUrl is required." },
      { status: 400 }
    );
  }

  const { data: merchant, error } = await supabase
    .from("affiliate_merchants")
    .insert({
      network_id: networkId,
      brand_id: brandId,
      external_merchant_id: externalMerchantId,
      name,
      domain,
      website_url: websiteUrl,
      country,
      affiliate_account_id: affiliateAccountId,
      supported_currencies: supportedCurrencies.length > 0 ? supportedCurrencies : ["USD"],
      commission_type: commissionType,
      fixed_commission_cents: fixedCommissionCents,
      default_commission_rate_bps: commissionBps,
      commission_notes: commissionNotes,
      integration_status: integrationStatus,
      is_approved: isApproved,
    })
    .select()
    .single();

  if (error || !merchant) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create affiliate merchant." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    brandId,
    action: "affiliate_merchant.created",
    entityType: "affiliate_merchant",
    entityId: merchant.id,
    newValue: { name, domain, country, commissionType, isApproved },
  });

  return NextResponse.json({ merchant }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { errorResponse, session, supabase } = await requireAdminPermission(
    "plans.manage"
  );
  if (errorResponse || !session || !supabase) return errorResponse!;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (body.target === "resolve_log" && typeof body.logId === "string") {
    const { data, error } = await supabase
      .from("affiliate_integration_logs")
      .update({ resolved: true })
      .eq("id", body.logId)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ log: data });
  }

  if (body.target === "merchant" && typeof body.merchantId === "string") {
    const mUpdates: Record<string, unknown> = {};
    if (typeof body.isApproved === "boolean") mUpdates.is_approved = body.isApproved;
    if (typeof body.integrationStatus === "string") mUpdates.integration_status = body.integrationStatus;
    if (typeof body.country === "string" && body.country.trim()) mUpdates.country = body.country.trim();
    if (typeof body.commissionType === "string") mUpdates.commission_type = body.commissionType;
    if (typeof body.defaultCommissionRatePercent === "number") {
      mUpdates.default_commission_rate_bps = Math.round(body.defaultCommissionRatePercent * 100);
    }
    if (typeof body.fixedCommissionCents === "number") {
      mUpdates.fixed_commission_cents = Math.max(0, Math.round(body.fixedCommissionCents));
    }

    const { data: merchant, error } = await supabase
      .from("affiliate_merchants")
      .update(mUpdates)
      .eq("id", body.merchantId)
      .select()
      .single();
    if (error || !merchant) {
      return NextResponse.json({ error: error?.message ?? "Merchant update failed." }, { status: 400 });
    }
    await writeAdminAuditLog({
      actorId: session.userId,
      action: "affiliate_merchant.updated",
      entityType: "affiliate_merchant",
      entityId: merchant.id,
      newValue: mUpdates,
    });
    return NextResponse.json({ merchant });
  }

  if (body.target === "privacy") {
    const retentionDays = Math.max(30, Math.min(1825, Math.round(Number(body.retentionDays ?? 180))));
    const requireConsent = body.requireTrackingConsent === true;
    const disclosureBannerText =
      typeof body.disclosureBannerText === "string" && body.disclosureBannerText.trim()
        ? body.disclosureBannerText.trim()
        : undefined;

    const { data: cur } = await supabase
      .from("affiliate_privacy_settings")
      .select("id")
      .limit(1)
      .maybeSingle();

    const payload: Record<string, unknown> = {
      retention_days: retentionDays,
      require_tracking_consent: requireConsent,
      updated_by: session.userId,
      updated_at: new Date().toISOString(),
    };
    if (disclosureBannerText) payload.disclosure_banner_text = disclosureBannerText;

    const { data, error } = cur
      ? await supabase.from("affiliate_privacy_settings").update(payload).eq("id", cur.id).select().single()
      : await supabase.from("affiliate_privacy_settings").insert(payload).select().single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message ?? "Privacy update failed." }, { status: 400 });
    }
    return NextResponse.json({ privacySettings: data });
  }

  const networkKey = String(body.networkKey ?? "").trim();
  if (!networkKey) {
    return NextResponse.json({ error: "networkKey is required." }, { status: 400 });
  }

  const { data: before } = await supabase
    .from("affiliate_networks")
    .select("*")
    .eq("network_key", networkKey)
    .single();

  if (!before) {
    return NextResponse.json({ error: "Affiliate network not found." }, { status: 404 });
  }

  const nextStatus =
    typeof body.partnershipStatus === "string"
      ? body.partnershipStatus
      : before.partnership_status;
  const nextActive =
    typeof body.isActive === "boolean" ? body.isActive : before.is_active;

  if (nextActive && nextStatus !== "approved") {
    return NextResponse.json(
      {
        error:
          "Cannot activate an affiliate network until external partnership_status is 'approved'.",
      },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {
    partnership_status: nextStatus,
    is_active: nextActive,
  };
  if (typeof body.publisherId === "string") {
    updates.publisher_id = body.publisherId.trim() || null;
  }
  if (typeof body.trackingParamName === "string" && body.trackingParamName.trim()) {
    updates.tracking_param_name = body.trackingParamName.trim();
  }
  if (typeof body.disclosureText === "string" && body.disclosureText.trim()) {
    updates.disclosure_text = body.disclosureText.trim();
  }
  if (typeof body.attributionWindowDays === "number") {
    updates.attribution_window_days = Math.min(365, Math.max(1, Math.round(body.attributionWindowDays)));
  }

  const { data: updated, error } = await supabase
    .from("affiliate_networks")
    .update(updates)
    .eq("network_key", networkKey)
    .select()
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? "Network update failed." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "affiliate_network.updated",
    entityType: "affiliate_network",
    entityId: updated.id,
    previousValue: {
      partnership_status: before.partnership_status,
      is_active: before.is_active,
      publisher_id: before.publisher_id,
    },
    newValue: {
      partnership_status: updated.partnership_status,
      is_active: updated.is_active,
      publisher_id: updated.publisher_id,
    },
    reason: typeof body.reason === "string" ? body.reason : null,
  });

  return NextResponse.json({ network: updated });
}
