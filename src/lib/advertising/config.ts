export type AdFormatKey =
  | "homepage_banner"
  | "featured_brand"
  | "sponsored_product"
  | "category_ad"
  | "sponsored_search"
  | "custom_campaign";

export type AdPlacement = "homepage" | "category" | "brand" | "product" | "search";

export type CampaignLifecycleStatus =
  | "draft"
  | "pending_payment"
  | "payment_confirmed"
  | "under_review"
  | "approved"
  | "active"
  | "paused"
  | "rejected"
  | "completed"
  | "cancelled";

export interface AdPricingConfig {
  id: string;
  format_key: AdFormatKey;
  label: string;
  description: string;
  placement: AdPlacement;
  base_price_cents: number;
  currency: string;
  billing_unit: "month" | "campaign";
  is_custom: boolean;
  is_active: boolean;
  sort_order: number;
}

export const DEFAULT_AD_PRICING: AdPricingConfig[] = [
  {
    id: "default-homepage-banner",
    format_key: "homepage_banner",
    label: "Homepage Banner Advertisement",
    description:
      "High-visibility top-of-page hero banner across global discovery.",
    placement: "homepage",
    base_price_cents: 15000,
    currency: "USD",
    billing_unit: "month",
    is_custom: false,
    is_active: true,
    sort_order: 1,
  },
  {
    id: "default-featured-brand",
    format_key: "featured_brand",
    label: "Featured Brand Placement",
    description:
      "Prominent sponsored spotlight in homepage & directory brand showcases.",
    placement: "brand",
    base_price_cents: 10000,
    currency: "USD",
    billing_unit: "month",
    is_custom: false,
    is_active: true,
    sort_order: 2,
  },
  {
    id: "default-sponsored-product",
    format_key: "sponsored_product",
    label: "Sponsored Product Placement",
    description:
      "Elevated sponsored product card on product discovery feeds.",
    placement: "product",
    base_price_cents: 3000,
    currency: "USD",
    billing_unit: "month",
    is_custom: false,
    is_active: true,
    sort_order: 3,
  },
  {
    id: "default-category-ad",
    format_key: "category_ad",
    label: "Category Advertisement",
    description:
      "Targeted placement inside sector and category exploration pages.",
    placement: "category",
    base_price_cents: 7500,
    currency: "USD",
    billing_unit: "month",
    is_custom: false,
    is_active: true,
    sort_order: 4,
  },
  {
    id: "default-sponsored-search",
    format_key: "sponsored_search",
    label: "Sponsored Search Placement",
    description:
      "Distinctly labeled SPONSORED card alongside discovery search results.",
    placement: "search",
    base_price_cents: 7500,
    currency: "USD",
    billing_unit: "month",
    is_custom: false,
    is_active: true,
    sort_order: 5,
  },
  {
    id: "default-custom-campaign",
    format_key: "custom_campaign",
    label: "Custom Advertising Campaign",
    description:
      "Bespoke multi-placement promotion starting at $250.",
    placement: "homepage",
    base_price_cents: 25000,
    currency: "USD",
    billing_unit: "campaign",
    is_custom: true,
    is_active: true,
    sort_order: 6,
  },
];

export const ADVERTISING_POLICIES = [
  {
    code: "NO_FRAUD",
    title: "No Fraudulent Advertisements",
    detail:
      "Impersonation, counterfeit brand claims, deceptive billing schemes, or fake endorsements are strictly prohibited and immediately rejected.",
  },
  {
    code: "NO_MISLEADING",
    title: "No Misleading Claims",
    detail:
      "Pricing, availability, discounts, certifications, and performance statements must accurately reflect the landing page.",
  },
  {
    code: "SAFE_DESTINATIONS",
    title: "No Malicious Websites",
    detail:
      "Destination URLs must resolve via HTTPS to legitimate brand properties free of malware, phishing, or forced redirects.",
  },
  {
    code: "NO_PROHIBITED",
    title: "No Prohibited Products or Services",
    detail:
      "Illegal goods, regulated weapons, deceptive financial schemes, and unsafe products are ineligible for BRANDORA placements.",
  },
  {
    code: "IP_RESPECT",
    title: "No Copyright-Infringing Creative",
    detail:
      "Advertisers must hold commercial rights to all uploaded headlines, trademarks, photography, and creative assets.",
  },
] as const;

export const ALLOWED_AD_CURRENCIES = ["USD", "EUR", "GBP"] as const;

export function formatAdCurrency(
  amountCents: number,
  currency = "USD"
): string {
  const code = currency.toUpperCase();
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      maximumFractionDigits: amountCents % 100 === 0 ? 0 : 2,
    }).format(amountCents / 100);
  } catch {
    return `${code} ${(amountCents / 100).toFixed(2)}`;
  }
}

export function calculateCampaignPricing(params: {
  config: AdPricingConfig;
  startDate: string;
  endDate: string;
  customBudgetDollars?: number;
}): {
  durationDays: number;
  monthsBilled: number;
  totalCents: number;
} {
  const start = new Date(params.startDate);
  const end = new Date(params.endDate);
  const diffMs = end.getTime() - start.getTime();
  const durationDays = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));

  if (params.config.is_custom || params.config.billing_unit === "campaign") {
    const requestedCents = Math.round((params.customBudgetDollars ?? 0) * 100);
    const totalCents = Math.max(params.config.base_price_cents, requestedCents);
    return {
      durationDays,
      monthsBilled: 1,
      totalCents,
    };
  }

  const monthsBilled = Math.max(1, Math.ceil(durationDays / 30));
  return {
    durationDays,
    monthsBilled,
    totalCents: params.config.base_price_cents * monthsBilled,
  };
}

export function computeCtrPercent(clicks: number, impressions: number): number {
  if (impressions <= 0 || clicks <= 0) return 0;
  return Number(((clicks / impressions) * 100).toFixed(2));
}

export function isValidAdDestinationUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    // Reject obvious local/internal or malformed single-label hosts for ad destinations
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      !host.includes(".")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export const FORMAT_LABELS: Record<AdFormatKey, string> = {
  homepage_banner: "Homepage Banner",
  featured_brand: "Featured Brand",
  sponsored_product: "Sponsored Product",
  category_ad: "Category Advertisement",
  sponsored_search: "Sponsored Search",
  custom_campaign: "Custom Campaign",
};
