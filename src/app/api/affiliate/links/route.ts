import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAuditLog } from "@/lib/admin/rbac";
import {
  buildTrackedMerchantUrl,
  generateTrackingCode,
  type AffiliateNetworkKey,
} from "@/lib/affiliate/networks";
import { isValidAdDestinationUrl } from "@/lib/advertising/config";

export async function GET() {
  const { errorResponse, supabase } = await requireAdminPermission("products.read");
  if (errorResponse || !supabase) return errorResponse!;

  const { data, error } = await supabase
    .from("affiliate_links")
    .select(
      "*, affiliate_products(product_name), affiliate_networks(name, network_key, partnership_status, is_active), affiliate_merchants(name)"
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ links: data ?? [] });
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
  const merchantId = typeof body.merchantId === "string" && body.merchantId ? body.merchantId : null;
  const affiliateProductId =
    typeof body.affiliateProductId === "string" && body.affiliateProductId
      ? body.affiliateProductId
      : null;
  const rawDestinationUrl = String(body.destinationUrl ?? "").trim();
  const countryCode = String(body.countryCode ?? "Global").trim() || "Global";
  const campaignId =
    typeof body.campaignId === "string" && body.campaignId.trim()
      ? body.campaignId.trim()
      : null;
  const campaignSource = String(body.campaignSource ?? "platform").trim();
  const expiresAt =
    typeof body.expiresAt === "string" && body.expiresAt
      ? new Date(body.expiresAt).toISOString()
      : null;

  if (!networkId || !isValidAdDestinationUrl(rawDestinationUrl)) {
    return NextResponse.json(
      { error: "networkId and valid public HTTPS destinationUrl are required." },
      { status: 400 }
    );
  }

  const { data: network } = await supabase
    .from("affiliate_networks")
    .select("*")
    .eq("id", networkId)
    .single();

  if (!network || network.partnership_status !== "approved" || !network.is_active) {
    return NextResponse.json(
      {
        error:
          "Cannot generate active affiliate links for an unapproved or inactive network.",
      },
      { status: 403 }
    );
  }

  const trackingCode = generateTrackingCode("BRD");
  const taggedUrl = buildTrackedMerchantUrl({
    baseUrl: rawDestinationUrl,
    trackingParamName: network.tracking_param_name,
    trackingCode,
    publisherId: network.publisher_id,
    networkKey: network.network_key as AffiliateNetworkKey,
  });

  if (!taggedUrl) {
    return NextResponse.json(
      { error: "Failed to build valid affiliate destination URL." },
      { status: 400 }
    );
  }

  const { data: link, error } = await supabase
    .from("affiliate_links")
    .insert({
      tracking_code: trackingCode,
      affiliate_product_id: affiliateProductId,
      network_id: networkId,
      merchant_id: merchantId,
      destination_url: taggedUrl,
      country_code: countryCode,
      campaign_id: campaignId,
      campaign_source: campaignSource,
      is_active: true,
      expires_at: expiresAt,
    })
    .select()
    .single();

  if (error || !link) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create affiliate link." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "affiliate_link.created",
    entityType: "affiliate_link",
    entityId: link.id,
    newValue: { trackingCode, countryCode, campaignId, networkKey: network.network_key },
  });

  return NextResponse.json({ link }, { status: 201 });
}

export async function PATCH(request: Request) {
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

  const id = String(body.id ?? "").trim();
  if (!id) return NextResponse.json({ error: "id is required." }, { status: 400 });

  // Broken link detection check (validates external URL strictly before checking reachability)
  if (body.action === "check_health") {
    const { data: link } = await supabase
      .from("affiliate_links")
      .select("id, network_id, destination_url")
      .eq("id", id)
      .single();

    if (!link) {
      return NextResponse.json({ error: "Affiliate link not found." }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    if (!isValidAdDestinationUrl(link.destination_url)) {
      const { data: broken } = await supabase
        .from("affiliate_links")
        .update({
          link_health_status: "broken",
          http_status: 400,
          last_checked_at: nowIso,
          last_check_error: "Destination URL failed public domain validation.",
          is_active: false,
        })
        .eq("id", id)
        .select()
        .single();
      return NextResponse.json({ link: broken, healthy: false });
    }

    let statusCode: number | null = null;
    let healthy = false;
    let checkErr: string | null = null;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(link.destination_url, {
        method: "HEAD",
        redirect: "follow",
        signal: controller.signal,
      });
      clearTimeout(timer);
      statusCode = res.status;
      healthy = res.status >= 200 && res.status < 400;
      if (!healthy) checkErr = `HTTP status ${res.status}`;
    } catch (err) {
      checkErr = err instanceof Error ? err.message : "Destination unreachable";
      healthy = false;
    }

    const { data: updated } = await supabase
      .from("affiliate_links")
      .update({
        link_health_status: healthy ? "healthy" : "broken",
        http_status: statusCode,
        last_checked_at: nowIso,
        last_check_error: checkErr,
      })
      .eq("id", id)
      .select()
      .single();

    if (!healthy) {
      await supabase.from("affiliate_integration_logs").insert({
        network_id: link.network_id,
        severity: "warning",
        event_type: "affiliate_link.broken_detected",
        message: `Broken link detected (${link.destination_url}): ${checkErr ?? statusCode}`,
      });
    }

    return NextResponse.json({ link: updated, healthy });
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.isActive === "boolean") updates.is_active = body.isActive;
  if (typeof body.countryCode === "string" && body.countryCode.trim()) {
    updates.country_code = body.countryCode.trim();
  }
  if (body.expiresAt === null) updates.expires_at = null;
  else if (typeof body.expiresAt === "string" && body.expiresAt) {
    updates.expires_at = new Date(body.expiresAt).toISOString();
  }

  const { data, error } = await supabase
    .from("affiliate_links")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to update affiliate link." },
      { status: 400 }
    );
  }

  await writeAdminAuditLog({
    actorId: session.userId,
    action: "affiliate_link.updated",
    entityType: "affiliate_link",
    entityId: id,
    newValue: updates,
  });

  return NextResponse.json({ link: data });
}
