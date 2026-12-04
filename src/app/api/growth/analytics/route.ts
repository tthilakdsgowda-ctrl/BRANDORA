import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdminPermission } from "@/lib/admin/rbac";
import { checkPublicRateLimit } from "@/lib/security/trust";

const VALID_EVENTS = new Set([
  "landing_view",
  "cta_click",
  "customer_registration",
  "brand_registration",
  "ad_enquiry",
  "partnership_submitted",
  "referral_signup",
]);

/**
 * GET: Live PostgreSQL marketing & international growth telemetry (never fabricates metrics).
 */
export async function GET(request: Request) {
  const { errorResponse, supabase } = await requireAdminPermission("dashboard.read");
  if (errorResponse || !supabase) return errorResponse!;

  const { searchParams } = new URL(request.url);
  const days = Math.min(365, Math.max(1, Number(searchParams.get("days") ?? 30) || 30));
  const sinceIso = new Date(Date.now() - days * 86400 * 1000).toISOString();

  const [
    customersRes,
    brandsTotalRes,
    brandsVerifiedRes,
    campaignsRes,
    paidAdsRes,
    referralsRes,
    partnershipsRes,
    discoveryRes,
    attrRes,
    newsletterRes,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "customer"),
    supabase.from("brands").select("id, country").limit(2000),
    supabase
      .from("brands")
      .select("id", { count: "exact", head: true })
      .eq("is_verified", true),
    supabase.from("ad_campaigns").select("id", { count: "exact", head: true }),
    supabase
      .from("ad_campaigns")
      .select("id", { count: "exact", head: true })
      .eq("payment_status", "paid"),
    supabase
      .from("referral_events")
      .select("id, status", { count: "exact" })
      .in("status", ["qualified", "rewarded"]),
    supabase
      .from("partnership_applications")
      .select("id, status, country")
      .limit(500),
    supabase
      .from("discovery_events")
      .select("event_type, session_fingerprint")
      .gte("created_at", sinceIso)
      .limit(10000),
    supabase
      .from("growth_attribution_events")
      .select("utm_source, utm_campaign, country_code, event_name")
      .gte("created_at", sinceIso)
      .limit(10000),
    supabase
      .from("newsletter_subscribers")
      .select("id", { count: "exact", head: true })
      .is("unsubscribed_at", null),
  ]);

  const discoveryRows = discoveryRes.data ?? [];
  const attrRows = attrRes.data ?? [];

  const uniqueVisitors = new Set(
    discoveryRows.map((d) => d.session_fingerprint).filter(Boolean)
  ).size;
  const productViews = discoveryRows.filter((d) => d.event_type === "product_view").length;
  const outboundClicks = discoveryRows.filter(
    (d) => d.event_type === "official_website_click"
  ).length;

  // Real campaign attribution breakdown
  const campaignBuckets = new Map<
    string,
    { source: string; campaign: string; visits: number; conversions: number }
  >();
  const countryBreakdown = new Map<
    string,
    { country: string; brands: number; visits: number }
  >();

  for (const b of brandsTotalRes.data ?? []) {
    const c = (b.country || "Unknown").trim();
    const cur = countryBreakdown.get(c) ?? { country: c, brands: 0, visits: 0 };
    cur.brands += 1;
    countryBreakdown.set(c, cur);
  }

  for (const ev of attrRows) {
    const src = (ev.utm_source || "direct").trim();
    const camp = (ev.utm_campaign || "organic").trim();
    const k = `${src}::${camp}`;
    const cur = campaignBuckets.get(k) ?? {
      source: src,
      campaign: camp,
      visits: 0,
      conversions: 0,
    };
    if (ev.event_name === "landing_view") cur.visits += 1;
    else cur.conversions += 1;
    campaignBuckets.set(k, cur);

    const countryKey = (ev.country_code || "GLOBAL").trim();
    const cCur = countryBreakdown.get(countryKey) ?? {
      country: countryKey,
      brands: 0,
      visits: 0,
    };
    cCur.visits += 1;
    countryBreakdown.set(countryKey, cCur);
  }

  return NextResponse.json({
    days,
    kpis: {
      websiteVisitors: uniqueVisitors,
      customerRegistrations: customersRes.count ?? 0,
      brandRegistrations: (brandsTotalRes.data ?? []).length,
      verifiedBrands: brandsVerifiedRes.count ?? 0,
      productViews,
      outboundClicks,
      advertisingEnquiries: campaignsRes.count ?? 0,
      paidAdvertisers: paidAdsRes.count ?? 0,
      referralConversions: referralsRes.count ?? 0,
      partnershipApplications: (partnershipsRes.data ?? []).length,
      activeNewsletterSubscribers: newsletterRes.count ?? 0,
    },
    attribution: Array.from(campaignBuckets.values())
      .sort((a, b) => b.visits + b.conversions - (a.visits + a.conversions))
      .slice(0, 20),
    countries: Array.from(countryBreakdown.values())
      .sort((a, b) => b.brands + b.visits - (a.brands + a.visits))
      .slice(0, 20),
  });
}

/**
 * POST: Privacy-safe UTM campaign & landing attribution ingest.
 */
export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const ua = request.headers.get("user-agent") ?? "unknown";
  const day = new Date().toISOString().slice(0, 10);
  const fp = createHash("sha256").update(`${day}:${ip}:${ua}`).digest("hex").slice(0, 32);

  if (!checkPublicRateLimit(`growth-attr:${fp}`, 60, 60 * 1000)) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const eventName = String(body.eventName ?? "landing_view");
  if (!VALID_EVENTS.has(eventName)) {
    return NextResponse.json({ error: "Unsupported eventName." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ recorded: false, mode: "static_fallback" });
  }

  const { error } = await supabase.from("growth_attribution_events").insert({
    utm_source: typeof body.utmSource === "string" ? body.utmSource.slice(0, 64) : null,
    utm_medium: typeof body.utmMedium === "string" ? body.utmMedium.slice(0, 64) : null,
    utm_campaign: typeof body.utmCampaign === "string" ? body.utmCampaign.slice(0, 80) : null,
    experiment_key:
      typeof body.experimentKey === "string" ? body.experimentKey.slice(0, 64) : null,
    variant_key: typeof body.variantKey === "string" ? body.variantKey.slice(0, 32) : null,
    landing_path: String(body.landingPath ?? "/").slice(0, 160),
    country_code: String(body.countryCode ?? "GLOBAL").slice(0, 16),
    event_name: eventName,
    session_fingerprint: fp,
  });

  if (error) {
    return NextResponse.json({ recorded: false, error: error.message }, { status: 400 });
  }
  return NextResponse.json({ recorded: true });
}
