import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { supabaseNotConfiguredResponse } from "@/lib/auth/session";
import { checkPublicRateLimit } from "@/lib/security/trust";
import { extractPrivacySafeCountryCode } from "@/lib/affiliate/networks";

const DISCOVERY_EVENT_TYPES = new Set([
  "search_query",
  "search_result_click",
  "brand_view",
  "product_view",
  "official_website_click",
  "favourite_action",
  "brand_followed",
  "category_viewed",
]);

const INTEL_EVENT_MAP: Record<string, string> = {
  brand_view: "brand_profile_viewed",
  product_view: "product_viewed",
  official_website_click: "website_outbound_click",
  favourite_action: "product_saved",
  brand_followed: "brand_followed",
  category_viewed: "category_viewed",
  search_query: "search_performed",
  search_result_click: "search_result_click",
};

const CONVERSION_EVENT_TYPES = new Set([
  "official_site_visit",
  "product_interest",
  "lead_submit",
  "b2b_inquiry",
]);

const BOT_UA_PATTERN =
  /bot|crawler|spider|headless|phantom|selenium|playwright|puppeteer|curl|wget|python-requests/i;

function computeSessionFingerprint(request: Request): string {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const ua = request.headers.get("user-agent") ?? "unknown";
  const dailySalt = new Date().toISOString().slice(0, 10);
  return createHash("sha256")
    .update(`${dailySalt}:${ip}:${ua}`)
    .digest("hex")
    .slice(0, 32);
}

function isLikelyBot(request: Request): boolean {
  const ua = request.headers.get("user-agent") ?? "";
  return !ua.trim() || BOT_UA_PATTERN.test(ua);
}

function isUuid(val: unknown): val is string {
  return (
    typeof val === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val)
  );
}

async function logAnomaly(params: {
  campaignId?: string | null;
  advertisementId?: string | null;
  eventType: string;
  reason: string;
  fingerprint: string;
  userAgent: string;
  severity?: "low" | "medium" | "high";
}) {
  const admin = createSupabaseAdminClient();
  if (!admin) return;
  await admin.from("ad_traffic_anomalies").insert({
    campaign_id: params.campaignId ?? null,
    advertisement_id: params.advertisementId ?? null,
    event_type: params.eventType,
    reason: params.reason,
    session_fingerprint: params.fingerprint,
    user_agent: params.userAgent.slice(0, 200),
    severity: params.severity ?? "medium",
  });
}

export async function POST(request: Request) {
  const fingerprint = computeSessionFingerprint(request);
  const ua = request.headers.get("user-agent") ?? "";
  const countryCode = extractPrivacySafeCountryCode(request) ?? "GLOBAL";

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const eventType = String(body.eventType ?? "");

  if (!checkPublicRateLimit(`analytics:${fingerprint}`, 60, 60 * 1000)) {
    if (["impression", "click", "conversion"].includes(eventType)) {
      await logAnomaly({
        campaignId: isUuid(body.campaignId) ? body.campaignId : null,
        advertisementId: isUuid(body.advertisementId) ? body.advertisementId : null,
        eventType,
        reason: "Burst rate limit exceeded (60 events/min)",
        fingerprint,
        userAgent: ua,
        severity: "high",
      });
    }
    return NextResponse.json(
      { error: "Rate limit exceeded for analytics events." },
      { status: 429 }
    );
  }

  const supabase = await createSupabaseServerClient();

  if (DISCOVERY_EVENT_TYPES.has(eventType)) {
    if (isLikelyBot(request)) {
      return NextResponse.json({ recorded: false, filtered: "automated_traffic" });
    }
    if (!supabase) {
      return NextResponse.json({
        recorded: false,
        mode: "sample_catalog",
        eventType,
      });
    }

    const intelType = INTEL_EVENT_MAP[eventType];
    const searchQuery =
      typeof body.searchQuery === "string" ? body.searchQuery.trim().slice(0, 200) : null;
    const resultCount =
      typeof body.resultCount === "number" && Number.isFinite(body.resultCount)
        ? Math.max(0, Math.round(body.resultCount))
        : null;

    // Record to BI intelligence rollup tables + legacy discovery_events where applicable
    const rpcCalls: PromiseLike<unknown>[] = [
      supabase.rpc("record_intelligence_event", {
        p_event_type: intelType,
        p_session_id: fingerprint,
        p_brand_id: isUuid(body.brandId) ? body.brandId : null,
        p_product_id: isUuid(body.productId) ? body.productId : null,
        p_category_id: isUuid(body.categoryId) ? body.categoryId : null,
        p_country_code: countryCode,
        p_source: typeof body.source === "string" ? body.source.slice(0, 40) : "web",
        p_campaign_id: typeof body.campaignId === "string" ? body.campaignId.slice(0, 64) : null,
        p_search_query: searchQuery,
        p_result_count: resultCount,
      }),
    ];

    if (
      [
        "search_query",
        "search_result_click",
        "brand_view",
        "product_view",
        "official_website_click",
        "favourite_action",
      ].includes(eventType)
    ) {
      rpcCalls.push(
        supabase.rpc("record_discovery_event", {
          p_event_type: eventType,
          p_session_fingerprint: fingerprint,
          p_search_query: searchQuery,
          p_brand_id: isUuid(body.brandId) ? body.brandId : null,
          p_product_id: isUuid(body.productId) ? body.productId : null,
          p_metadata:
            body.metadata && typeof body.metadata === "object"
              ? { ...body.metadata, countryCode }
              : { countryCode },
        })
      );
    }

    const results = (await Promise.all(rpcCalls)) as { data?: boolean; error?: { message: string } }[];
    const primary = results[0];
    if (primary?.error) {
      return NextResponse.json({ recorded: false, error: primary.error.message });
    }
    return NextResponse.json({
      recorded: Boolean(primary?.data),
      deduplicated: !primary?.data,
    });
  }

  if (!supabase) return supabaseNotConfiguredResponse();

  if (eventType === "impression") {
    const advertisementId = String(body.advertisementId ?? "");
    const campaignId = String(body.campaignId ?? "");
    const placement = String(body.placement ?? "homepage");
    if (!isUuid(advertisementId) || !isUuid(campaignId)) {
      return NextResponse.json(
        { error: "Valid UUID advertisementId and campaignId are required." },
        { status: 400 }
      );
    }
    if (isLikelyBot(request)) {
      await logAnomaly({
        campaignId,
        advertisementId,
        eventType,
        reason: "Automated/crawler user agent filtered from impression billing",
        fingerprint,
        userAgent: ua,
        severity: "low",
      });
      return NextResponse.json({ recorded: false, filtered: "automated_traffic" });
    }

    const { data, error } = await supabase.rpc("record_impression_event", {
      p_advertisement_id: advertisementId,
      p_campaign_id: campaignId,
      p_placement: placement,
      p_session_fingerprint: fingerprint,
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ recorded: Boolean(data), deduplicated: !data });
  }

  if (eventType === "click") {
    const targetType = String(body.targetType ?? "");
    if (!["product", "brand_website", "advertisement"].includes(targetType)) {
      return NextResponse.json({ error: "Invalid targetType." }, { status: 400 });
    }
    if (
      targetType === "advertisement" &&
      (!isUuid(body.advertisementId) || !isUuid(body.campaignId))
    ) {
      return NextResponse.json(
        { error: "advertisementId and campaignId are required for advertisement clicks." },
        { status: 400 }
      );
    }
    if (targetType === "advertisement" && isLikelyBot(request)) {
      await logAnomaly({
        campaignId: String(body.campaignId),
        advertisementId: String(body.advertisementId),
        eventType: "ad_click",
        reason: "Automated/crawler user agent filtered from ad click metrics",
        fingerprint,
        userAgent: ua,
        severity: "medium",
      });
      return NextResponse.json({ recorded: false, filtered: "automated_traffic" });
    }

    const { data, error } = await supabase.rpc("record_click_event", {
      p_target_type: targetType,
      p_product_id: isUuid(body.productId) ? body.productId : null,
      p_brand_id: isUuid(body.brandId) ? body.brandId : null,
      p_advertisement_id: isUuid(body.advertisementId) ? body.advertisementId : null,
      p_campaign_id: isUuid(body.campaignId) ? body.campaignId : null,
      p_session_fingerprint: fingerprint,
      p_referrer: request.headers.get("referer"),
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    if (data && targetType === "advertisement" && isUuid(body.campaignId)) {
      const admin = createSupabaseAdminClient();
      if (admin) {
        const { data: camp } = await admin
          .from("campaigns")
          .select("id, pricing_model, unit_price_cents, spent_cents, budget_cents")
          .eq("id", body.campaignId)
          .single();
        if (camp && camp.pricing_model === "cpc") {
          const cost = Math.max(1, camp.unit_price_cents ?? 50);
          const nextSpent = Math.min(camp.budget_cents, (camp.spent_cents ?? 0) + cost);
          await admin
            .from("campaigns")
            .update({
              spent_cents: nextSpent,
              ...(nextSpent >= camp.budget_cents ? { campaign_status: "completed" } : {}),
            })
            .eq("id", camp.id);
        }
      }
    }

    return NextResponse.json({ recorded: Boolean(data), deduplicated: !data });
  }

  if (eventType === "conversion") {
    const advertisementId = String(body.advertisementId ?? "");
    const campaignId = String(body.campaignId ?? "");
    const convType = CONVERSION_EVENT_TYPES.has(String(body.conversionType ?? ""))
      ? String(body.conversionType)
      : "official_site_visit";

    if (!isUuid(advertisementId) || !isUuid(campaignId)) {
      return NextResponse.json(
        { error: "Valid UUID advertisementId and campaignId are required." },
        { status: 400 }
      );
    }
    if (isLikelyBot(request)) {
      return NextResponse.json({ recorded: false, filtered: "automated_traffic" });
    }

    const admin = createSupabaseAdminClient();
    if (!admin) return supabaseNotConfiguredResponse();

    const { error } = await admin.from("ad_conversion_events").insert({
      campaign_id: campaignId,
      advertisement_id: advertisementId,
      event_type: convType,
      session_fingerprint: fingerprint,
    });

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ recorded: false, deduplicated: true });
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ recorded: true, deduplicated: false });
  }

  return NextResponse.json({ error: "Unsupported eventType." }, { status: 400 });
}
