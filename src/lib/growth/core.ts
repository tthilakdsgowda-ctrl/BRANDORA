import { createHash, randomBytes } from "node:crypto";

export interface CustomerAcquisitionLanding {
  slug:
    | "fashion-discovery"
    | "electronics-discovery"
    | "beauty-discovery"
    | "lifestyle-discovery"
    | "global-brand-discovery";
  title: string;
  headline: string;
  description: string;
  categoryFilter: string | null;
  seoKeywords: string[];
  primaryCtaLabel: string;
  primaryCtaHref: string;
}

export const CUSTOMER_ACQUISITION_PAGES: CustomerAcquisitionLanding[] = [
  {
    slug: "fashion-discovery",
    title: "Fashion Brand Discovery",
    headline: "Discover Verified Independent & Luxury Fashion Houses",
    description:
      "Compare craftsmanship, regional collections, and direct official storefronts across global apparel, footwear, and tailoring labels.",
    categoryFilter: "Fashion",
    seoKeywords: ["verified fashion brands", "global apparel discovery", "official luxury stores"],
    primaryCtaLabel: "Explore Fashion Brands",
    primaryCtaHref: "/categories/fashion",
  },
  {
    slug: "electronics-discovery",
    title: "Consumer Electronics Discovery",
    headline: "Compare Precision Audio, Computing & Connected Hardware Brands",
    description:
      "Explore official hardware manufacturers, warranty-backed consumer electronics, and regional pricing without reseller clutter.",
    categoryFilter: "Electronics",
    seoKeywords: ["consumer electronics brands", "official audio stores", "verified tech labels"],
    primaryCtaLabel: "Explore Electronics Brands",
    primaryCtaHref: "/categories/electronics",
  },
  {
    slug: "beauty-discovery",
    title: "Clean Beauty & Skincare Discovery",
    headline: "Explore Transparent Skincare, Fragrance & Beauty Houses",
    description:
      "Verify authentic beauty brands and connect directly with official regional e-commerce stores to avoid counterfeit marketplaces.",
    categoryFilter: "Beauty",
    seoKeywords: ["verified skincare brands", "official beauty stores", "clean beauty discovery"],
    primaryCtaLabel: "Explore Beauty Brands",
    primaryCtaHref: "/categories/beauty",
  },
  {
    slug: "lifestyle-discovery",
    title: "Modern Lifestyle & Design Discovery",
    headline: "Discover Home Objects, Travel Carry & Everyday Lifestyle Labels",
    description:
      "Compare minimalist homeware, industrial design brands, and functional everyday goods sourced directly from verified creators.",
    categoryFilter: "Lifestyle",
    seoKeywords: ["lifestyle brands", "minimalist design brands", "modern homeware stores"],
    primaryCtaLabel: "Explore Lifestyle Brands",
    primaryCtaHref: "/categories/lifestyle",
  },
  {
    slug: "global-brand-discovery",
    title: "Global Brand Discovery Hub",
    headline: "Explore Verified Brands Across Every Country & Category",
    description:
      "Navigate country directories from India, the United States, Japan, the UK, and Germany with direct official store transparency.",
    categoryFilter: null,
    seoKeywords: ["global brand directory", "discover international brands", "brand discovery platform"],
    primaryCtaLabel: "Browse Country Hubs",
    primaryCtaHref: "/countries",
  },
];

export const PARTNERSHIP_TYPES = [
  { value: "brand_onboarding", label: "Global Brand Flagship Onboarding" },
  { value: "affiliate_merchant", label: "Affiliate Network / Merchant Partnership" },
  { value: "distribution_media", label: "Editorial, Press & Media Collaboration" },
  { value: "regional_expansion", label: "Country / Regional Market Expansion" },
  { value: "strategic_sponsor", label: "Enterprise Sponsorship & Co-Marketing" },
] as const;

export function generateReferralCode(seedUserId: string): string {
  const hashPart = createHash("sha256")
    .update(`${seedUserId}:${randomBytes(4).toString("hex")}`)
    .digest("hex")
    .toUpperCase()
    .slice(0, 6);
  return `BR-${hashPart}`;
}

export function buildUnsubscribeUrl(siteUrl: string, token: string): string {
  const cleanOrigin = siteUrl.replace(/\/+$/, "");
  return `${cleanOrigin}/unsubscribe?token=${encodeURIComponent(token)}`;
}

export function buildSocialShareUrls(targetUrl: string, title: string) {
  const encodedUrl = encodeURIComponent(targetUrl);
  const encodedTitle = encodeURIComponent(title);
  return {
    x: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    whatsapp: `https://api.whatsapp.com/send?text=${encodedTitle}%20${encodedUrl}`,
  };
}
