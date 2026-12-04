export type DiscoveryEventType =
  | "search_query"
  | "search_result_click"
  | "brand_view"
  | "product_view"
  | "official_website_click"
  | "favourite_action"
  | "brand_followed"
  | "category_viewed";

function postBeacon(payload: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  try {
    const body = JSON.stringify(payload);
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon("/api/analytics/track", blob);
      return;
    }
    fetch("/api/analytics/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Analytics must never interrupt user navigation.
  }
}

export function trackDiscoveryEvent(payload: {
  eventType: DiscoveryEventType;
  searchQuery?: string;
  brandId?: string;
  productId?: string;
  categoryId?: string;
  resultCount?: number;
  metadata?: Record<string, unknown>;
}) {
  postBeacon(payload);
}

export function trackAdImpression(payload: {
  advertisementId: string;
  campaignId: string;
  placement: string;
}) {
  postBeacon({
    eventType: "impression",
    ...payload,
  });
}

export function trackAdClick(payload: {
  advertisementId: string;
  campaignId: string;
  brandId?: string;
}) {
  postBeacon({
    eventType: "click",
    targetType: "advertisement",
    ...payload,
  });
}

export function trackAdConversion(payload: {
  advertisementId: string;
  campaignId: string;
  conversionType?: "official_site_visit" | "product_interest" | "lead_submit" | "b2b_inquiry";
}) {
  postBeacon({
    eventType: "conversion",
    conversionType: payload.conversionType ?? "official_site_visit",
    advertisementId: payload.advertisementId,
    campaignId: payload.campaignId,
  });
}
