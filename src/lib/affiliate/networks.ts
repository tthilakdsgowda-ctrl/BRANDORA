import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { isValidAdDestinationUrl } from "@/lib/advertising/config";

export type AffiliateNetworkKey =
  | "amazon_associates"
  | "cj_affiliate"
  | "awin"
  | "impact"
  | "rakuten_advertising"
  | "cuelinks"
  | "custom_partner";

export type CommissionStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled"
  | "reversed"
  | "adjusted"
  | "paid";

export interface AffiliateNetworkCapabilities {
  webhooks: boolean;
  postback: boolean;
  conversionApi: boolean;
  reportImport: boolean;
}

export interface AffiliateNetworkSpec {
  networkKey: AffiliateNetworkKey;
  name: string;
  trackingParamName: string;
  webhookSecretEnvName: string;
  requiredEnvCredentials: string[];
  capabilities: AffiliateNetworkCapabilities;
  attributionNotes: string;
  disclosureRequirement: string;
}

export const AFFILIATE_NETWORK_SPECS: Record<
  AffiliateNetworkKey,
  AffiliateNetworkSpec
> = {
  amazon_associates: {
    networkKey: "amazon_associates",
    name: "Amazon Associates",
    trackingParamName: "tag",
    webhookSecretEnvName: "AFFILIATE_AMAZON_WEBHOOK_SECRET",
    requiredEnvCredentials: [
      "AFFILIATE_AMAZON_ACCESS_KEY",
      "AFFILIATE_AMAZON_SECRET_KEY",
    ],
    capabilities: {
      webhooks: false,
      postback: false,
      conversionApi: true,
      reportImport: true,
    },
    attributionNotes:
      "24-hour standard session attribution window; Amazon does not push real-time conversion webhooks—requires PA-API 5.0 / Associates report imports.",
    disclosureRequirement:
      "As an Amazon Associate, BRANDORA earns from qualifying purchases.",
  },
  cj_affiliate: {
    networkKey: "cj_affiliate",
    name: "CJ Affiliate",
    trackingParamName: "sid",
    webhookSecretEnvName: "AFFILIATE_CJ_WEBHOOK_SECRET",
    requiredEnvCredentials: ["AFFILIATE_CJ_API_TOKEN"],
    capabilities: {
      webhooks: false,
      postback: false,
      conversionApi: true,
      reportImport: true,
    },
    attributionNotes:
      "Supports Shopper ID (`sid`) parameter and scheduled Commission Detail GraphQL API pulls / CSV imports.",
    disclosureRequirement:
      "Clear partner affiliate disclosure near outbound CTA.",
  },
  awin: {
    networkKey: "awin",
    name: "Awin",
    trackingParamName: "clickref",
    webhookSecretEnvName: "AFFILIATE_AWIN_WEBHOOK_SECRET",
    requiredEnvCredentials: ["AFFILIATE_AWIN_API_TOKEN"],
    capabilities: {
      webhooks: true,
      postback: true,
      conversionApi: true,
      reportImport: true,
    },
    attributionNotes:
      "Uses `clickref` sub-ID attribution with Publisher Transaction API and signed webhook/postback notifications.",
    disclosureRequirement:
      "Clear affiliate relationship disclosure per ASA/FTC guidelines.",
  },
  impact: {
    networkKey: "impact",
    name: "Impact",
    trackingParamName: "subId1",
    webhookSecretEnvName: "AFFILIATE_IMPACT_WEBHOOK_SECRET",
    requiredEnvCredentials: [
      "AFFILIATE_IMPACT_ACCOUNT_SID",
      "AFFILIATE_IMPACT_AUTH_TOKEN",
    ],
    capabilities: {
      webhooks: true,
      postback: true,
      conversionApi: true,
      reportImport: true,
    },
    attributionNotes:
      "Supports `subId1` attribution parameter, real-time signed postbacks/webhooks, and Actions API sync.",
    disclosureRequirement:
      "Clear affiliate relationship disclosure near outbound merchant links.",
  },
  rakuten_advertising: {
    networkKey: "rakuten_advertising",
    name: "Rakuten Advertising",
    trackingParamName: "u1",
    webhookSecretEnvName: "AFFILIATE_RAKUTEN_WEBHOOK_SECRET",
    requiredEnvCredentials: ["AFFILIATE_RAKUTEN_API_TOKEN"],
    capabilities: {
      webhooks: true,
      postback: true,
      conversionApi: true,
      reportImport: true,
    },
    attributionNotes:
      "Uses `u1` signature sub-ID attribution alongside Rakuten Events/Transaction Reporting API and S2S postbacks.",
    disclosureRequirement:
      "Visible affiliate relationship notice alongside partner merchant links.",
  },
  cuelinks: {
    networkKey: "cuelinks",
    name: "Cuelinks",
    trackingParamName: "subid",
    webhookSecretEnvName: "AFFILIATE_CUELINKS_WEBHOOK_SECRET",
    requiredEnvCredentials: ["AFFILIATE_CUELINKS_API_KEY"],
    capabilities: {
      webhooks: true,
      postback: true,
      conversionApi: true,
      reportImport: true,
    },
    attributionNotes:
      "Uses `subid` campaign parameter and Cuelinks campaign/transaction API reporting.",
    disclosureRequirement:
      "Visible affiliate disclosure on product & deal placements.",
  },
  custom_partner: {
    networkKey: "custom_partner",
    name: "Custom Approved Partner Network",
    trackingParamName: "subid",
    webhookSecretEnvName: "AFFILIATE_CUSTOM_WEBHOOK_SECRET",
    requiredEnvCredentials: [],
    capabilities: {
      webhooks: true,
      postback: true,
      conversionApi: false,
      reportImport: true,
    },
    attributionNotes:
      "Supports signed custom merchant postbacks and manual/scheduled report imports.",
    disclosureRequirement:
      "Clear affiliate disclosure stating external checkout occurs on the participating merchant website.",
  },
};

const BOT_UA_REGEX =
  /bot|crawler|spider|headless|phantom|selenium|playwright|puppeteer|curl|wget|python-requests/i;

export function isSuspectedBotUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent || !userAgent.trim()) return true;
  return BOT_UA_REGEX.test(userAgent);
}

export function extractPrivacySafeCountryCode(
  request: Request,
  explicitCountry?: string | null
): string | null {
  const raw =
    explicitCountry ??
    request.headers.get("x-vercel-ip-country") ??
    request.headers.get("cf-ipcountry") ??
    request.headers.get("x-country-code") ??
    "";
  const cleaned = raw.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(cleaned) && cleaned !== "XX") {
    return cleaned;
  }
  return null;
}

export function areNetworkEnvCredentialsPresent(
  networkKey: AffiliateNetworkKey
): boolean {
  const spec = AFFILIATE_NETWORK_SPECS[networkKey];
  if (!spec) return false;
  if (spec.requiredEnvCredentials.length === 0) return true;
  return spec.requiredEnvCredentials.every((envName) =>
    Boolean(process.env[envName]?.trim())
  );
}

/**
 * Generates an attributed merchant URL strictly adhering to approved network parameters
 * and destination URL validation. Preserves the authentic merchant host.
 */
export function buildTrackedMerchantUrl(params: {
  baseUrl: string;
  trackingParamName: string;
  trackingCode: string;
  publisherId?: string | null;
  networkKey: AffiliateNetworkKey;
}): string | null {
  if (!isValidAdDestinationUrl(params.baseUrl)) {
    return null;
  }

  try {
    const url = new URL(params.baseUrl.trim());
    if (params.networkKey === "amazon_associates") {
      if (params.publisherId?.trim()) {
        url.searchParams.set("tag", params.publisherId.trim());
      }
      url.searchParams.set("ascsubtag", params.trackingCode);
    } else {
      url.searchParams.set(params.trackingParamName || "subid", params.trackingCode);
    }
    return url.toString();
  } catch {
    return null;
  }
}

export function generateTrackingCode(prefix = "BRD"): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase();
  return `${prefix}-${ts}-${rand}`;
}

export function computeAnonymousAffiliateSessionId(request: Request): string {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  const ua = request.headers.get("user-agent") ?? "unknown";
  const daySalt = new Date().toISOString().slice(0, 10);
  return createHash("sha256")
    .update(`${daySalt}:${ip}:${ua}`)
    .digest("hex")
    .slice(0, 24);
}

export function verifyAffiliateWebhookSignature(params: {
  networkKey: AffiliateNetworkKey;
  rawBody: string;
  signatureHeader: string | null;
}): { configured: boolean; valid: boolean } {
  const spec = AFFILIATE_NETWORK_SPECS[params.networkKey];
  if (!spec) return { configured: false, valid: false };

  const secret = process.env[spec.webhookSecretEnvName]?.trim();
  if (!secret) {
    return { configured: false, valid: false };
  }
  if (!params.signatureHeader) {
    return { configured: true, valid: false };
  }

  const expected = createHmac("sha256", secret)
    .update(params.rawBody, "utf8")
    .digest("hex");

  try {
    const cleanHeader = params.signatureHeader
      .replace(/^sha256=/i, "")
      .trim();
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(cleanHeader, "hex");
    return {
      configured: true,
      valid: a.length === b.length && timingSafeEqual(a, b),
    };
  } catch {
    return { configured: true, valid: false };
  }
}

/**
 * Computes partner commission from actual reported order amount + fixed/percentage rule.
 * Never fabricates commissions when external merchant reporting omits valid values.
 */
export function calculateCommissionCents(params: {
  reportedCommissionCents?: number | null;
  orderAmountCents: number;
  commissionType?: "percentage" | "fixed";
  commissionRateBps?: number | null;
  fixedCommissionCents?: number | null;
}): number {
  if (
    typeof params.reportedCommissionCents === "number" &&
    Number.isFinite(params.reportedCommissionCents) &&
    params.reportedCommissionCents >= 0
  ) {
    return Math.round(params.reportedCommissionCents);
  }
  if (params.commissionType === "fixed") {
    return Math.max(0, Math.round(params.fixedCommissionCents ?? 0));
  }
  const bps = Math.max(0, Math.min(10000, Math.round(params.commissionRateBps ?? 0)));
  return Math.round((Math.max(0, params.orderAmountCents) * bps) / 10000);
}

export function convertToUsdEquivalentCents(
  amountCents: number,
  currency: string,
  fxRateToUsd = 1
): number {
  if (currency.toUpperCase() === "USD") return Math.round(amountCents);
  const safeRate = Number.isFinite(fxRateToUsd) && fxRateToUsd > 0 ? fxRateToUsd : 1;
  return Math.round(amountCents * safeRate);
}

export interface AffiliateConversionRecord {
  commission_status: CommissionStatus;
  commission_amount_cents: number;
  order_amount_cents: number;
  adjustment_delta_cents?: number | null;
}

/**
 * Deterministic affiliate commission & conversion metrics calculator.
 * Distinguishes estimated (pending) vs confirmed (approved/paid/adjusted) earnings,
 * counts total vs valid clicks, and accounts for rejections, cancellations & reversals.
 */
export function computeAffiliateMetrics(
  totalClicks: number,
  conversions: AffiliateConversionRecord[],
  validClicksCount?: number
) {
  const validClicks = validClicksCount ?? totalClicks;
  let reportedConversions = 0;
  let confirmedPurchases = 0;
  let pendingCommissionsCents = 0;
  let approvedCommissionsCents = 0;
  let rejectedCommissionsCents = 0;
  let reversedCommissionsCents = 0;

  for (const c of conversions) {
    const baseAmt = Math.max(0, c.commission_amount_cents ?? 0);
    const netAmt = Math.max(0, baseAmt + (c.adjustment_delta_cents ?? 0));
    reportedConversions += 1;

    if (c.commission_status === "pending") {
      pendingCommissionsCents += netAmt;
    } else if (
      c.commission_status === "approved" ||
      c.commission_status === "paid" ||
      c.commission_status === "adjusted"
    ) {
      confirmedPurchases += 1;
      approvedCommissionsCents += netAmt;
    } else if (
      c.commission_status === "rejected" ||
      c.commission_status === "cancelled"
    ) {
      rejectedCommissionsCents += baseAmt;
    } else if (c.commission_status === "reversed") {
      reversedCommissionsCents += baseAmt;
    }
  }

  const conversionRatePercent =
    validClicks > 0 && confirmedPurchases > 0
      ? Number(((confirmedPurchases / validClicks) * 100).toFixed(2))
      : 0;

  return {
    totalClicks,
    validClicks,
    reportedConversions,
    confirmedPurchases,
    conversionRatePercent,
    estimatedPendingCents: pendingCommissionsCents,
    confirmedEarningsCents: approvedCommissionsCents,
    pendingCommissionsCents,
    approvedCommissionsCents,
    rejectedCommissionsCents,
    reversedCommissionsCents,
    netAffiliateEarningsCents: approvedCommissionsCents,
  };
}
