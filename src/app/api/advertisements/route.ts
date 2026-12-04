import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function getViewerFingerprint(request: Request): string {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const ua = request.headers.get("user-agent") ?? "unknown";
  const dailySalt = new Date().toISOString().slice(0, 10);
  return createHash("sha256")
    .update(`${dailySalt}:${ip}:${ua}`)
    .digest("hex")
    .slice(0, 32);
}

/**
 * Controlled Advertisement Delivery Service (Phase 22)
 * - Serves ONLY admin-approved, payment-confirmed, active ads within schedule dates and remaining budget.
 * - Filters out placements disabled by admin in ad_pricing_configs.
 * - Applies targeting restrictions (country, category), frequency capping, and rotation.
 * - Never alters or influences organic search/discovery ranking.
 */
export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({
      advertisements: [],
      configured: false,
      fallback: { label: "Advertise on BRANDORA", href: "/advertise" },
    });
  }

  const { searchParams } = new URL(request.url);
  const placement = searchParams.get("placement");
  const format = searchParams.get("format");
  const categoryId = searchParams.get("categoryId");
  const country = searchParams.get("country")?.trim().toLowerCase() ?? "";
  const excludeIds = new Set(
    (searchParams.get("excludeIds") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );

  const nowIso = new Date().toISOString();

  // Check placement enablement & inventory limit
  let inventoryLimit = 4;
  if (placement) {
    const { data: slotConfigs } = await supabase
      .from("ad_pricing_configs")
      .select("is_active, inventory_limit")
      .eq("placement", placement);

    if (slotConfigs && slotConfigs.length > 0) {
      const anyActive = slotConfigs.some((c) => c.is_active);
      if (!anyActive) {
        return NextResponse.json({
          advertisements: [],
          configured: true,
          placementDisabled: true,
          fallback: { label: "Advertise on BRANDORA", href: "/advertise" },
        });
      }
      inventoryLimit = Math.max(...slotConfigs.map((c) => c.inventory_limit ?? 4));
    }
  }

  let query = supabase
    .from("advertisements")
    .select(
      "id, campaign_id, brand_id, format, placement, headline, description, cta_label, creative_url, target_url, is_sponsored, target_category_id, target_product_id, target_country, brands(id, slug, name, tagline, country, logo_url), campaigns!inner(id, start_date, end_date, budget_cents, spent_cents, campaign_status, approval_status, payment_status, audience_targeting, frequency_cap_per_session)"
    )
    .eq("approval_status", "approved")
    .eq("is_sponsored", true)
    .eq("is_paused", false)
    .eq("campaigns.approval_status", "approved")
    .eq("campaigns.payment_status", "confirmed")
    .eq("campaigns.campaign_status", "active")
    .lte("campaigns.start_date", nowIso)
    .gte("campaigns.end_date", nowIso)
    .limit(24);

  if (placement) {
    query = query.eq("placement", placement);
  }
  if (format) {
    query = query.eq("format", format);
  }
  if (categoryId) {
    query = query.eq("target_category_id", categoryId);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const candidates = data ?? [];
  const fingerprint = getViewerFingerprint(request);

  // Inspect recent impressions (last 24h) for session frequency capping
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: recentImpressions } = await supabase
    .from("impressions")
    .select("advertisement_id")
    .eq("session_fingerprint", fingerprint)
    .gte("created_at", since24h);

  const sessionImpCounts = new Map<string, number>();
  for (const row of recentImpressions ?? []) {
    sessionImpCounts.set(
      row.advertisement_id,
      (sessionImpCounts.get(row.advertisement_id) ?? 0) + 1
    );
  }

  const eligible = candidates.filter((ad) => {
    const camp = ad.campaigns as unknown as {
      budget_cents?: number;
      spent_cents?: number;
      audience_targeting?: { countries?: string[]; categories?: string[] } | null;
      frequency_cap_per_session?: number;
    } | null;

    if (!camp) return false;
    // Budget cap enforcement
    if ((camp.spent_cents ?? 0) >= (camp.budget_cents ?? 0)) {
      return false;
    }

    // Country targeting restriction check
    const targetCountries = [
      ...(ad.target_country ? [ad.target_country] : []),
      ...(camp.audience_targeting?.countries ?? []),
    ]
      .map((c) => c.trim().toLowerCase())
      .filter((c) => c && c !== "global" && c !== "all");

    if (country && targetCountries.length > 0 && !targetCountries.includes(country)) {
      return false;
    }

    // Frequency cap enforcement per daily session fingerprint
    const cap = camp.frequency_cap_per_session ?? 3;
    if ((sessionImpCounts.get(ad.id) ?? 0) >= cap) {
      return false;
    }

    return true;
  });

  // Sort to deprioritize already-seen ads in current session & rotate fairly
  eligible.sort((a, b) => {
    const aExcluded = excludeIds.has(a.id) ? 1 : 0;
    const bExcluded = excludeIds.has(b.id) ? 1 : 0;
    if (aExcluded !== bExcluded) return aExcluded - bExcluded;

    const aSeen = sessionImpCounts.get(a.id) ?? 0;
    const bSeen = sessionImpCounts.get(b.id) ?? 0;
    if (aSeen !== bSeen) return aSeen - bSeen;

    // Deterministic rotation hash per hour
    const hourKey = nowIso.slice(0, 13);
    const hashA = createHash("md5").update(`${hourKey}:${a.id}`).digest("hex");
    const hashB = createHash("md5").update(`${hourKey}:${b.id}`).digest("hex");
    return hashA.localeCompare(hashB);
  });

  const selected = eligible.slice(0, inventoryLimit).map((ad) => ({
    ...ad,
    disclosureLabel: "Sponsored",
  }));

  return NextResponse.json({
    advertisements: selected,
    configured: true,
    inventoryLimit,
    fallback: { label: "Advertise on BRANDORA", href: "/advertise" },
  });
}
