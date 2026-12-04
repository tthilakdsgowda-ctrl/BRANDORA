import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { isValidAdDestinationUrl } from "@/lib/advertising/config";
import {
  computeAnonymousAffiliateSessionId,
  extractPrivacySafeCountryCode,
  isSuspectedBotUserAgent,
} from "@/lib/affiliate/networks";
import { checkPublicRateLimit } from "@/lib/security/trust";

/**
 * Public Affiliate Redirect Route (`/r/[code]`).
 * - Validates destination URL (open-redirect prevention), link activity, expiration & network approval.
 * - Filters bots, enforces duplicate hourly protection & rate limiting, respects privacy opt-out cookie.
 * - Logs brand, product, merchant, network, campaign & country safely (zero customer PII).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const trackingCode = decodeURIComponent(code).trim();
  const { searchParams } = new URL(request.url);
  const campaignSource = searchParams.get("src") ?? "discovery";
  const explicitCountry = searchParams.get("country");

  const rawSession = computeAnonymousAffiliateSessionId(request);
  if (!checkPublicRateLimit(`aff-click:${rawSession}`, 45, 60 * 1000)) {
    return NextResponse.json(
      { error: "Rate limit exceeded for outbound affiliate links." },
      { status: 429 }
    );
  }

  const admin = createSupabaseAdminClient();
  const supabase = admin ?? (await createSupabaseServerClient());
  if (!supabase) return supabaseNotConfiguredResponse();

  const { data: link, error } = await supabase
    .from("affiliate_links")
    .select(
      "*, affiliate_products(id, product_id, brand_id, expires_at), affiliate_networks(id, name, partnership_status, is_active)"
    )
    .eq("tracking_code", trackingCode)
    .maybeSingle();

  if (error || !link) {
    return NextResponse.json(
      { error: "Affiliate tracking link not found." },
      { status: 404 }
    );
  }

  const net = link.affiliate_networks as unknown as {
    id: string;
    name: string;
    partnership_status: string;
    is_active: boolean;
  } | null;
  const prod = link.affiliate_products as unknown as {
    id: string;
    product_id: string | null;
    brand_id: string | null;
    expires_at: string | null;
  } | null;

  const cookieHeader = request.headers.get("cookie") ?? "";
  const optedOut = cookieHeader.includes("brandora_aff_optout=1");
  const anonId = optedOut ? "opted_out" : rawSession;
  const botSuspected = isSuspectedBotUserAgent(request.headers.get("user-agent"));
  const countryCode = extractPrivacySafeCountryCode(
    request,
    explicitCountry ?? (link.country_code !== "Global" ? link.country_code : null)
  );

  const nowMs = Date.now();
  const hourBucket = new Date();
  hourBucket.setUTCMinutes(0, 0, 0);
  const dedupBucketIso = hourBucket.toISOString();

  const isExpired =
    !link.is_active ||
    link.link_health_status === "broken" ||
    (link.expires_at && new Date(link.expires_at).getTime() <= nowMs) ||
    (prod?.expires_at && new Date(prod.expires_at).getTime() <= nowMs);

  const networkApproved =
    net && net.partnership_status === "approved" && net.is_active === true;

  const baseClickPayload = {
    tracking_code: trackingCode,
    affiliate_link_id: link.id,
    affiliate_product_id: prod?.id ?? null,
    product_id: prod?.product_id ?? null,
    brand_id: prod?.brand_id ?? null,
    network_id: link.network_id,
    merchant_id: link.merchant_id,
    campaign_id: link.campaign_id ?? null,
    campaign_source: campaignSource,
    country_code: countryCode,
    anonymous_session_id: anonId,
    is_bot_suspected: botSuspected,
    dedup_bucket: dedupBucketIso,
  };

  if (!networkApproved) {
    if (admin) {
      await admin.from("affiliate_clicks").insert({
        ...baseClickPayload,
        is_valid: false,
        redirect_status: "inactive_network",
      });
    }
    return NextResponse.json(
      { error: "Affiliate partnership is not active." },
      { status: 403 }
    );
  }

  if (isExpired) {
    if (admin) {
      await admin.from("affiliate_clicks").insert({
        ...baseClickPayload,
        is_valid: false,
        redirect_status: "expired",
      });
    }
    return new NextResponse(
      `<!doctype html><html><body style="font-family:sans-serif;padding:40px;max-width:560px;margin:auto;"><h2>Offer Link Expired</h2><p>This partner offer link has expired or is temporarily unavailable.</p><p><a href="/products">Browse BRANDORA Products</a></p></body></html>`,
      { status: 410, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }

  if (!isValidAdDestinationUrl(link.destination_url)) {
    if (admin) {
      await admin.from("affiliate_clicks").insert({
        ...baseClickPayload,
        is_valid: false,
        redirect_status: "invalid_destination",
      });
    }
    return NextResponse.json(
      { error: "Invalid destination URL on affiliate link." },
      { status: 400 }
    );
  }

  let isDuplicate = false;
  if (admin && !optedOut) {
    const { data: prior } = await admin
      .from("affiliate_clicks")
      .select("id")
      .eq("tracking_code", trackingCode)
      .eq("anonymous_session_id", anonId)
      .eq("dedup_bucket", dedupBucketIso)
      .eq("is_valid", true)
      .limit(1)
      .maybeSingle();
    if (prior) isDuplicate = true;
  }

  if (admin) {
    await admin.from("affiliate_clicks").insert({
      ...baseClickPayload,
      is_duplicate: isDuplicate,
      is_valid: !botSuspected && !isDuplicate,
      redirect_status: "redirected",
    });
  }

  return NextResponse.redirect(link.destination_url, {
    status: 302,
    headers: {
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer-when-downgrade",
    },
  });
}
