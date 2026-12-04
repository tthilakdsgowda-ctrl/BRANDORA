export type AdFormatKey =
  | "homepage_banner"
  | "featured_brand"
  | "sponsored_product"
  | "category_ad"
  | "sponsored_search"
  | "community_sponsored_post"
  | "country_spotlight"
  | "business_network_ad"
  | "custom_campaign";

export type AdPlacement =
  | "homepage"
  | "brand"
  | "product"
  | "category"
  | "search"
  | "community"
  | "country"
  | "business_network";

export type AdPricingModel = "flat_rate" | "cpc" | "cpm";

export type AdvertiserAccountStatus =
  | "pending"
  | "under_review"
  | "approved"
  | "rejected"
  | "suspended"
  | "restricted";

export type CampaignLifecycleStatus =
  | "draft"
  | "pending_payment"
  | "payment_confirmed"
  | "pending_review"
  | "under_review"
  | "approved"
  | "rejected"
  | "scheduled"
  | "active"
  | "paused"
  | "completed"
  | "cancelled";

export interface AudienceTargeting {
  countries?: string[];
  categories?: string[];
  languages?: string[];
  interests?: string[];
  devices?: string[];
}

export interface AdPricingConfig {
  id: string;
  format_key: AdFormatKey;
  label: string;
  description: string;
  placement: AdPlacement;
  base_price_cents: number;
  currency: string;
  billing_unit: "month" | "campaign";
  pricing_model?: AdPricingModel;
  cpc_cents?: number;
  cpm_cents?: number;
  min_budget_cents?: number;
  min_duration_days?: number;
  max_duration_days?: number;
  inventory_limit?: number;
  country_pricing_overrides?: Record<string, number>;
  is_custom: boolean;
  is_active: boolean;
  sort_order: number;
}

export const PLACEMENT_METADATA: Record<
  AdPlacement,
  { label: string; description: string; disclosure: string }
> = {
  homepage: {
    label: "Homepage Featured Ad",
    description: "Hero spotlight across BRANDORA's main discovery landing view.",
    disclosure: "Sponsored",
  },
  brand: {
    label: "Sponsored Brand Placement",
    description: "Highlighted card on /brands directory showcases.",
    disclosure: "Sponsored",
  },
  product: {
    label: "Sponsored Product Placement",
    description: "Prominent product feature inside product discovery feeds.",
    disclosure: "Sponsored",
  },
  category: {
    label: "Category Advertisement",
    description: "Targeted placement inside category discovery views.",
    disclosure: "Sponsored",
  },
  search: {
    label: "Sponsored Search Placement",
    description: "Distinctly badged Sponsored slot beside organic search results.",
    disclosure: "Sponsored",
  },
  community: {
    label: "Community Sponsored Post",
    description: "Clearly disclosed Sponsored card within BRANDORA Community feeds.",
    disclosure: "Sponsored",
  },
  country: {
    label: "Country-Specific Ad",
    description: "Regional Sponsored slot on international /countries hubs.",
    disclosure: "Sponsored",
  },
  business_network: {
    label: "Business Network Ad",
    description: "B2B Sponsored spotlight for suppliers, OEMs & distributors.",
    disclosure: "Sponsored",
  },
};

export const DEFAULT_AD_PRICING: AdPricingConfig[] = [
  {
    id: "default-homepage-banner",
    format_key: "homepage_banner",
    label: "Homepage Banner Advertisement",
    description: "High-visibility top-of-page hero banner across global discovery.",
    placement: "homepage",
    base_price_cents: 15000,
    currency: "USD",
    billing_unit: "month",
    pricing_model: "flat_rate",
    cpc_cents: 75,
    cpm_cents: 1200,
    min_budget_cents: 3000,
    min_duration_days: 1,
    max_duration_days: 365,
    inventory_limit: 4,
    country_pricing_overrides: {},
    is_custom: false,
    is_active: true,
    sort_order: 1,
  },
  {
    id: "default-featured-brand",
    format_key: "featured_brand",
    label: "Featured Brand Placement",
    description: "Prominent sponsored spotlight in homepage & directory brand showcases.",
    placement: "brand",
    base_price_cents: 10000,
    currency: "USD",
    billing_unit: "month",
    pricing_model: "flat_rate",
    cpc_cents: 60,
    cpm_cents: 900,
    min_budget_cents: 3000,
    min_duration_days: 1,
    max_duration_days: 365,
    inventory_limit: 4,
    country_pricing_overrides: {},
    is_custom: false,
    is_active: true,
    sort_order: 2,
  },
  {
    id: "default-sponsored-product",
    format_key: "sponsored_product",
    label: "Sponsored Product Placement",
    description: "Elevated sponsored product card on product discovery feeds.",
    placement: "product",
    base_price_cents: 3000,
    currency: "USD",
    billing_unit: "month",
    pricing_model: "flat_rate",
    cpc_cents: 40,
    cpm_cents: 600,
    min_budget_cents: 3000,
    min_duration_days: 1,
    max_duration_days: 365,
    inventory_limit: 6,
    country_pricing_overrides: {},
    is_custom: false,
    is_active: true,
    sort_order: 3,
  },
  {
    id: "default-category-ad",
    format_key: "category_ad",
    label: "Category Advertisement",
    description: "Targeted placement inside sector and category exploration pages.",
    placement: "category",
    base_price_cents: 7500,
    currency: "USD",
    billing_unit: "month",
    pricing_model: "flat_rate",
    cpc_cents: 50,
    cpm_cents: 800,
    min_budget_cents: 3000,
    min_duration_days: 1,
    max_duration_days: 365,
    inventory_limit: 4,
    country_pricing_overrides: {},
    is_custom: false,
    is_active: true,
    sort_order: 4,
  },
  {
    id: "default-sponsored-search",
    format_key: "sponsored_search",
    label: "Sponsored Search Placement",
    description: "Distinctly labeled SPONSORED card alongside discovery search results.",
    placement: "search",
    base_price_cents: 7500,
    currency: "USD",
    billing_unit: "month",
    pricing_model: "flat_rate",
    cpc_cents: 65,
    cpm_cents: 950,
    min_budget_cents: 3000,
    min_duration_days: 1,
    max_duration_days: 365,
    inventory_limit: 3,
    country_pricing_overrides: {},
    is_custom: false,
    is_active: true,
    sort_order: 5,
  },
  {
    id: "default-custom-campaign",
    format_key: "custom_campaign",
    label: "Custom Advertising Campaign",
    description: "Bespoke multi-placement promotion starting at $250.",
    placement: "homepage",
    base_price_cents: 25000,
    currency: "USD",
    billing_unit: "campaign",
    pricing_model: "flat_rate",
    cpc_cents: 80,
    cpm_cents: 1000,
    min_budget_cents: 25000,
    min_duration_days: 1,
    max_duration_days: 365,
    inventory_limit: 4,
    country_pricing_overrides: {},
    is_custom: true,
    is_active: true,
    sort_order: 6,
  },
  {
    id: "default-community-sponsored-post",
    format_key: "community_sponsored_post",
    label: "Community Sponsored Post",
    description: "Clearly disclosed Sponsored post card inside BRANDORA Community feeds.",
    placement: "community",
    base_price_cents: 6000,
    currency: "USD",
    billing_unit: "month",
    pricing_model: "flat_rate",
    cpc_cents: 45,
    cpm_cents: 700,
    min_budget_cents: 3000,
    min_duration_days: 1,
    max_duration_days: 180,
    inventory_limit: 3,
    country_pricing_overrides: {},
    is_custom: false,
    is_active: true,
    sort_order: 7,
  },
  {
    id: "default-country-spotlight",
    format_key: "country_spotlight",
    label: "Country-Specific Advertisement",
    description: "Localized Sponsored spotlight across country and regional discovery hubs.",
    placement: "country",
    base_price_cents: 9000,
    currency: "USD",
    billing_unit: "month",
    pricing_model: "flat_rate",
    cpc_cents: 60,
    cpm_cents: 900,
    min_budget_cents: 3000,
    min_duration_days: 1,
    max_duration_days: 365,
    inventory_limit: 4,
    country_pricing_overrides: {},
    is_custom: false,
    is_active: true,
    sort_order: 8,
  },
  {
    id: "default-business-network-ad",
    format_key: "business_network_ad",
    label: "Business Network Advertisement",
    description: "Sponsored B2B supplier, manufacturer, and distributor highlight inside B2B Network.",
    placement: "business_network",
    base_price_cents: 12000,
    currency: "USD",
    billing_unit: "month",
    pricing_model: "flat_rate",
    cpc_cents: 80,
    cpm_cents: 1100,
    min_budget_cents: 5000,
    min_duration_days: 7,
    max_duration_days: 365,
    inventory_limit: 4,
    country_pricing_overrides: {},
    is_custom: false,
    is_active: true,
    sort_order: 9,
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
  {
    code: "SPONSORED_DISCLOSURE",
    title: "Transparent Sponsored Disclosure",
    detail:
      "All paid placements carry clear Sponsored labeling and never alter organic search or discovery rankings.",
  },
] as const;

export const ALLOWED_AD_CURRENCIES = ["USD", "EUR", "GBP", "INR"] as const;

export function formatAdCurrency(amountCents: number, currency = "USD"): string {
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

export function resolveCountryOverridePrice(
  config: AdPricingConfig,
  country?: string | null
): number {
  const overrides = config.country_pricing_overrides ?? {};
  if (!country) return config.base_price_cents;
  const trimmed = country.trim();
  const upper = trimmed.toUpperCase();
  const matchKey = Object.keys(overrides).find(
    (k) => k.toUpperCase() === upper || k.toLowerCase() === trimmed.toLowerCase()
  );
  if (matchKey && Number.isFinite(overrides[matchKey]) && overrides[matchKey] >= 500) {
    return Math.round(overrides[matchKey]);
  }
  return config.base_price_cents;
}

export function calculateCampaignPricing(params: {
  config: AdPricingConfig;
  startDate: string;
  endDate: string;
  customBudgetDollars?: number;
  country?: string | null;
}): {
  durationDays: number;
  monthsBilled: number;
  totalCents: number;
  pricingModel: AdPricingModel;
  unitPriceCents: number;
  minBudgetCents: number;
} {
  const start = new Date(params.startDate);
  const end = new Date(params.endDate);
  const diffMs = end.getTime() - start.getTime();
  const durationDays = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  const pricingModel: AdPricingModel = params.config.pricing_model ?? "flat_rate";
  const effectiveBase = resolveCountryOverridePrice(params.config, params.country);
  const minBudgetCents = Math.max(500, params.config.min_budget_cents ?? 3000);

  if (pricingModel === "cpc" || pricingModel === "cpm") {
    const requestedCents = Math.round((params.customBudgetDollars ?? 0) * 100);
    const totalCents = Math.max(minBudgetCents, effectiveBase, requestedCents);
    const unitPriceCents =
      pricingModel === "cpc"
        ? params.config.cpc_cents ?? 50
        : params.config.cpm_cents ?? 800;
    return {
      durationDays,
      monthsBilled: 1,
      totalCents,
      pricingModel,
      unitPriceCents,
      minBudgetCents,
    };
  }

  if (params.config.is_custom || params.config.billing_unit === "campaign") {
    const requestedCents = Math.round((params.customBudgetDollars ?? 0) * 100);
    const totalCents = Math.max(effectiveBase, minBudgetCents, requestedCents);
    return {
      durationDays,
      monthsBilled: 1,
      totalCents,
      pricingModel: "flat_rate",
      unitPriceCents: effectiveBase,
      minBudgetCents,
    };
  }

  const monthsBilled = Math.max(1, Math.ceil(durationDays / 30));
  return {
    durationDays,
    monthsBilled,
    totalCents: Math.max(minBudgetCents, effectiveBase * monthsBilled),
    pricingModel: "flat_rate",
    unitPriceCents: effectiveBase,
    minBudgetCents,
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
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host.startsWith("192.168.") ||
      host.startsWith("10.") ||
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
  community_sponsored_post: "Community Sponsored Post",
  country_spotlight: "Country Spotlight",
  business_network_ad: "Business Network Ad",
  custom_campaign: "Custom Campaign",
};

export const CAMPAIGN_STATUS_META: Record<
  CampaignLifecycleStatus,
  { label: string; badgeClass: string }
> = {
  draft: { label: "Draft", badgeClass: "bg-[#F3F4F6] text-[#374151]" },
  pending_payment: { label: "Pending Payment", badgeClass: "bg-amber-100 text-amber-800" },
  payment_confirmed: { label: "Payment Confirmed", badgeClass: "bg-blue-100 text-blue-800" },
  pending_review: { label: "Pending Review", badgeClass: "bg-indigo-100 text-indigo-800" },
  under_review: { label: "Under Review", badgeClass: "bg-indigo-100 text-indigo-800" },
  approved: { label: "Approved", badgeClass: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "Rejected", badgeClass: "bg-red-100 text-red-800" },
  scheduled: { label: "Scheduled", badgeClass: "bg-purple-100 text-purple-800" },
  active: { label: "Active", badgeClass: "bg-emerald-100 text-emerald-800" },
  paused: { label: "Paused", badgeClass: "bg-slate-200 text-slate-800" },
  completed: { label: "Completed", badgeClass: "bg-zinc-200 text-zinc-800" },
  cancelled: { label: "Cancelled", badgeClass: "bg-red-50 text-red-700" },
};
