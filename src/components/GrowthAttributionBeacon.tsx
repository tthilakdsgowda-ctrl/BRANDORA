"use client";

import { useEffect } from "react";

interface GrowthAttributionBeaconProps {
  landingPath: string;
  countryCode?: string;
}

export function GrowthAttributionBeacon({
  landingPath,
  countryCode = "GLOBAL",
}: GrowthAttributionBeaconProps) {
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const utmSource = params.get("utm_source");
      const utmMedium = params.get("utm_medium");
      const utmCampaign = params.get("utm_campaign");
      const experimentKey = params.get("exp");
      const variantKey = params.get("var");

      // Track anonymous landing view only when analytics consent is not explicitly denied
      const consent = window.localStorage.getItem("brandora_analytics_consent");
      if (consent === "denied") return;

      void fetch("/api/growth/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventName: "landing_view",
          landingPath,
          countryCode,
          utmSource,
          utmMedium,
          utmCampaign,
          experimentKey,
          variantKey,
        }),
      });
    } catch {
      // Ignore storage or offline network errors
    }
  }, [landingPath, countryCode]);

  return null;
}
