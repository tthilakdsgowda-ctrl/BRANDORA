import type { Metadata } from "next";

export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

export interface CountrySeoTarget {
  slug: string;
  title: string;
  countryName: string;
  hreflang: string;
  currency: string;
  languageLabel: string;
  description: string;
}

export const COUNTRY_SEO_TARGETS: CountrySeoTarget[] = [
  {
    slug: "indian-brands",
    title: "Indian Brands",
    countryName: "India",
    hreflang: "en-IN",
    currency: "INR",
    languageLabel: "English (India)",
    description:
      "Discover verified Indian consumer brands, D2C labels, craftsmanship houses, and official online stores on BRANDORA.",
  },
  {
    slug: "american-brands",
    title: "American Brands",
    countryName: "United States",
    hreflang: "en-US",
    currency: "USD",
    languageLabel: "English (US)",
    description:
      "Explore top American technology, fashion, outdoor, and lifestyle brands with transparent pricing and official store links.",
  },
  {
    slug: "japanese-brands",
    title: "Japanese Brands",
    countryName: "Japan",
    hreflang: "en-JP",
    currency: "JPY",
    languageLabel: "English (Japan)",
    description:
      "Browse precision Japanese engineering, minimalist homeware, audio hardware, and apparel brands on BRANDORA.",
  },
  {
    slug: "british-brands",
    title: "British Brands",
    countryName: "United Kingdom",
    hreflang: "en-GB",
    currency: "GBP",
    languageLabel: "English (UK)",
    description:
      "Discover iconic British heritage houses, tailoring labels, and innovative UK consumer brands on BRANDORA.",
  },
  {
    slug: "german-brands",
    title: "German Brands",
    countryName: "Germany",
    hreflang: "en-DE",
    currency: "EUR",
    languageLabel: "English (Germany)",
    description:
      "Explore German design, horology, industrial craft, and everyday consumer engineering brands on BRANDORA.",
  },
];

export const CORE_CATEGORY_SLUGS = [
  { slug: "fashion", name: "Fashion" },
  { slug: "electronics", name: "Electronics" },
  { slug: "beauty", name: "Beauty" },
  { slug: "sports", name: "Sports" },
  { slug: "lifestyle", name: "Lifestyle" },
  { slug: "home", name: "Home" },
  { slug: "jewellery", name: "Jewellery" },
  { slug: "accessories", name: "Accessories" },
] as const;

export interface EditorialGuide {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  categoryLabel: "Article" | "Category Guide" | "Brand Discovery Story";
  publishedAt: string;
  updatedAt: string;
  author: string;
  summary: string;
  sections: { heading: string; body: string }[];
  relatedLinks: { label: string; href: string }[];
}

export const BUILTIN_EDITORIAL_GUIDES: EditorialGuide[] = [
  {
    slug: "how-to-discover-verified-global-brands",
    title: "How to Discover Verified Global Brands & Official Stores Safely",
    metaTitle: "How to Discover Verified Global Brands Safely | BRANDORA Guides",
    metaDescription:
      "Learn how BRANDORA verifies official brand domains, separates organic discovery from sponsored slots, and compares identical product variants.",
    categoryLabel: "Article",
    publishedAt: "2026-06-01",
    updatedAt: "2026-12-01",
    author: "BRANDORA Editorial Team",
    summary:
      "A practical buyer guide to verifying official brand storefronts, spotting identical SKU comparisons, and understanding transparent sponsorship disclosures.",
    sections: [
      {
        heading: "1. Verifying Official Brand Ownership",
        body: "Genuine brand profiles link directly to official domains checked during brand verification workflows. Look for consistent domain ownership and clear business contact records before purchasing.",
      },
      {
        heading: "2. Keeping Organic Discovery Independent",
        body: "BRANDORA separates organic search and category rankings from paid SPONSORED placements and affiliate offers, ensuring editorial and discovery lists stay transparent.",
      },
      {
        heading: "3. Exact-Variant Price Comparison",
        body: "Comparing offers works only when SKU, finish, capacity, and regional specifications match identically across authorized sellers.",
      },
    ],
    relatedLinks: [
      { label: "Explore Global Brands", href: "/brands" },
      { label: "Browse Electronics", href: "/categories/electronics" },
      { label: "Browse Fashion", href: "/categories/fashion" },
    ],
  },
  {
    slug: "japanese-precision-audio-and-design-brands-guide",
    title: "Global Brand Discovery Story: Japanese Audio & Craftsmanship Houses",
    metaTitle: "Japanese Audio & Design Brands Discovery Guide | BRANDORA",
    metaDescription:
      "Explore why Japanese industrial design, personal audio engineering, and studio homeware continue to lead global discovery trends.",
    categoryLabel: "Brand Discovery Story",
    publishedAt: "2026-07-15",
    updatedAt: "2026-12-01",
    author: "BRANDORA Editorial Team",
    summary:
      "Inside Japan's engineering-first studios balancing acoustic fidelity, repairability, and quiet minimalist aesthetics.",
    sections: [
      {
        heading: "Engineering Longevity Over Seasonal Cycles",
        body: "Japanese electronics and homeware makers prioritize tactile hardware tolerances, replaceable components, and multi-year product support.",
      },
      {
        heading: "Exploring Electronics & Home Categories",
        body: "Compare specifications across headphones, DACs, stoneware, and architectural lighting in BRANDORA's Electronics and Home directories.",
      },
    ],
    relatedLinks: [
      { label: "Japanese Brands Directory", href: "/countries/japanese-brands" },
      { label: "Electronics Category", href: "/categories/electronics" },
      { label: "Home Category", href: "/categories/home" },
    ],
  },
  {
    slug: "guide-to-fashion-beauty-and-accessories-discovery",
    title: "Category Guide: Exploring Modern Fashion, Beauty & Accessories Brands",
    metaTitle: "Fashion, Beauty & Accessories Brand Guide | BRANDORA",
    metaDescription:
      "Navigate independent ateliers, botanical skincare innovators, and architectural leathergoods across BRANDORA global categories.",
    categoryLabel: "Category Guide",
    publishedAt: "2026-09-10",
    updatedAt: "2026-12-01",
    author: "BRANDORA Editorial Team",
    summary:
      "How global shoppers explore emerging regional ateliers across Europe, Asia, and North America.",
    sections: [
      {
        heading: "Independent Tailoring & Material Provenance",
        body: "Modern fashion and accessory houses differentiate through traceable textiles, small-batch leathercraft, and direct-to-consumer flagship stores.",
      },
      {
        heading: "Clean Formulations in Global Beauty",
        body: "Explore transparent ingredient disclosures across skincare and botanical fragrance studios worldwide.",
      },
    ],
    relatedLinks: [
      { label: "Fashion Brands & Products", href: "/categories/fashion" },
      { label: "Beauty Discovery", href: "/categories/beauty" },
      { label: "Accessories Directory", href: "/categories/accessories" },
    ],
  },
];

/**
 * Programmatic SEO Indexability Gate.
 * Prevents thin, empty, or duplicate programmatic pages from entering search indexes.
 */
export function evaluateIndexability(params: {
  brandCount: number;
  productCount: number;
  uniqueContentLength: number;
  isDuplicate?: boolean;
}): { index: boolean; follow: boolean; reason: string } {
  if (params.isDuplicate) {
    return { index: false, follow: true, reason: "duplicate_page" };
  }
  if (params.brandCount + params.productCount < 1) {
    return { index: false, follow: true, reason: "empty_entity_list" };
  }
  if (params.uniqueContentLength < 40) {
    return { index: false, follow: true, reason: "insufficient_unique_content" };
  }
  return { index: true, follow: true, reason: "indexable" };
}

export function buildSeoMetadata(params: {
  title: string;
  description: string;
  canonicalPath: string;
  index?: boolean;
  follow?: boolean;
  ogType?: "website" | "article";
  imageUrl?: string | null;
  languages?: Record<string, string>;
}): Metadata {
  const baseUrl = getSiteUrl();
  const cleanPath = params.canonicalPath.startsWith("/")
    ? params.canonicalPath
    : `/${params.canonicalPath}`;
  const canonicalUrl = `${baseUrl}${cleanPath}`;
  const ogImage = params.imageUrl || `${baseUrl}/logos/app-icon.svg`;

  return {
    title: params.title,
    description: params.description,
    alternates: {
      canonical: canonicalUrl,
      ...(params.languages ? { languages: params.languages } : {}),
    },
    robots: {
      index: params.index ?? true,
      follow: params.follow ?? true,
    },
    openGraph: {
      type: params.ogType ?? "website",
      url: canonicalUrl,
      title: params.title,
      description: params.description,
      siteName: "BRANDORA",
      images: [{ url: ogImage, alt: params.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: params.title,
      description: params.description,
      images: [ogImage],
    },
  };
}
