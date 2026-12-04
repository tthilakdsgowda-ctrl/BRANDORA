"use client";

import React, { useEffect, useState } from "react";
import Script from "next/script";

const CONSENT_STORAGE_KEY = "brandora_analytics_consent";

/**
 * Privacy-first Google Analytics 4 integration.
 * Loads GA4 scripts ONLY when NEXT_PUBLIC_GA_MEASUREMENT_ID is configured
 * AND the user has explicitly granted analytics consent.
 */
export function GoogleAnalytics() {
  const rawId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim();
  const measurementId =
    rawId && /^(G|GT|AW|UA)-[A-Z0-9-]+$/i.test(rawId) ? rawId : undefined;
  const [consent, setConsent] = useState<"granted" | "denied" | "unset">("unset");

  useEffect(() => {
    if (!measurementId) return;
    try {
      const saved = window.localStorage.getItem(CONSENT_STORAGE_KEY);
      if (saved === "granted" || saved === "denied") {
        setConsent(saved);
      }
    } catch {
      // Ignore storage access errors
    }
  }, [measurementId]);

  if (!measurementId) return null;

  const choose = (choice: "granted" | "denied") => {
    setConsent(choice);
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, choice);
    } catch {
      // ignore
    }
  };

  return (
    <>
      {consent === "granted" && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(
              measurementId
            )}`}
            strategy="afterInteractive"
          />
          <Script id="brandora-ga4-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${measurementId}', { anonymize_ip: true });
            `}
          </Script>
        </>
      )}

      {consent === "unset" && (
        <aside
          aria-label="Analytics privacy preference"
          className="fixed bottom-4 left-4 z-40 max-w-sm rounded-2xl border border-[#E2E5EB] bg-white p-4 shadow-lg"
        >
          <p className="text-xs leading-relaxed text-[#6B7280]">
            BRANDORA uses optional privacy-respecting analytics (anonymized IP) to measure organic search discovery and conversions.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => choose("granted")}
              className="rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#315CF5]"
            >
              Allow Analytics
            </button>
            <button
              type="button"
              onClick={() => choose("denied")}
              className="rounded-lg border border-[#E2E5EB] px-3 py-1.5 text-xs font-medium text-[#6B7280] hover:text-[#111111]"
            >
              Decline
            </button>
          </div>
        </aside>
      )}
    </>
  );
}
