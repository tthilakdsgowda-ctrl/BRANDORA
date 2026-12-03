import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseNotConfiguredResponse } from "@/lib/auth/session";

const DISCOVERY_EVENT_TYPES = new Set([
  "search_query",
  "search_result_click",
  "brand_view",
  "product_view",
  "official_website_click",
  "favourite_action",
]);

const BOT_UA_PATTERN =
  /bot|crawler|spider|headless|phantom|selenium|playwright|puppeteer|curl|wget|python-requests/i;

function computeSessionFingerprint(request: Request): string {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const ua = request.headers.get("user-agent") ?? "unknown";
  return createHash("sha256").update(`${ip}:${ua}`).digest("hex").slice(0, 32);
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

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const eventType = String(body.eventType ?? "");
  const fingerprint = computeSessionFingerprint(request);

  const supabase = await createSupabaseServerClient();

  // Privacy-respecting discovery event tracking (search, views, store clicks, favourites)
  if (DISCOVERY_EVENT_TYPES.has(eventType)) {
    if (!supabase) {
      return NextResponse.json({
        recorded: false,
        mode: "sample_catalog",
        eventType,
      });
    }

    const { data, error } = await supabase.rpc("record_discovery_event", {
      p_event_type: eventType,
      p_session_fingerprint: fingerprint,
      p_search_query:
        typeof body.searchQuery === "string" ? body.searchQuery : null,
      p_brand_id: isUuid(body.brandId) ? body.brandId : null,
      p_product_id: isUuid(body.productId) ? body.productId : null,
      p_metadata:
        body.metadata && typeof body.metadata === "object" ? body.metadata : {},
    });

    if (error) {
      return NextResponse.json({ recorded: false, error: error.message });
    }
    return NextResponse.json({ recorded: Boolean(data), deduplicated: !data });
  }

  if (!supabase) return supabaseNotConfiguredResponse();

  if (eventType === "impression") {
    if (isLikelyBot(request)) {
      return NextResponse.json({ recorded: false, filtered: "automated_traffic" });
    }
    const advertisementId = String(body.advertisementId ?? "");
    const campaignId = String(body.campaignId ?? "");
    const placement = String(body.placement ?? "homepage");
    if (!isUuid(advertisementId) || !isUuid(campaignId)) {
      return NextResponse.json(
        { error: "Valid UUID advertisementId and campaignId are required." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase.rpc("record_impression_event", {
      p_advertisement_id: advertisementId,
      p_campaign_id: campaignId,
      p_placement: placement,
      p_session_fingerprint: fingerprint,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ recorded: Boolean(data), deduplicated: !data });
  }

  if (eventType === "click") {
    const targetType = String(body.targetType ?? "");
    if (!["product", "brand_website", "advertisement"].includes(targetType)) {
      return NextResponse.json({ error: "Invalid targetType." }, { status: 400 });
    }
    if (targetType === "advertisement" && isLikelyBot(request)) {
      return NextResponse.json({ recorded: false, filtered: "automated_traffic" });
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

    const { data, error } = await supabase.rpc("record_click_event", {
      p_target_type: targetType,
      p_product_id: isUuid(body.productId) ? body.productId : null,
      p_brand_id: isUuid(body.brandId) ? body.brandId : null,
      p_advertisement_id: isUuid(body.advertisementId)
        ? body.advertisementId
        : null,
      p_campaign_id: isUuid(body.campaignId) ? body.campaignId : null,
      p_session_fingerprint: fingerprint,
      p_referrer: request.headers.get("referer"),
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ recorded: Boolean(data), deduplicated: !data });
  }

  return NextResponse.json(
    { error: "Unsupported eventType." },
    { status: 400 }
  );
}
