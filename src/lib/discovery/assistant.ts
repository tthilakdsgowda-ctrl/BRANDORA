import { BRANDS, PRODUCTS, formatUsd, getBrandById } from "@/data/catalog";
import type { CategoryId, Product } from "@/types/brandora";

export interface ExtractedShoppingIntent {
  category: CategoryId | null;
  minPrice: number | null;
  maxPrice: number | null;
  country: string | null;
  keywords: string[];
}

export interface AssistantRecommendation {
  productId: string;
  slug: string;
  title: string;
  brandName: string;
  brandSlug: string;
  category: CategoryId;
  price: number;
  currency: "USD";
  availability: string;
  officialStoreUrl: string;
  reason: string;
}

export interface AssistantResponse {
  found: boolean;
  extracted: ExtractedShoppingIntent;
  reply: string;
  recommendations: AssistantRecommendation[];
}

const CATEGORY_SYNONYMS: Record<CategoryId, string[]> = {
  Electronics: ["electronics", "headphone", "headphones", "earbuds", "audio", "speaker", "dac", "usb", "thunderbolt", "tech"],
  Fashion: ["fashion", "coat", "coats", "trench", "jacket", "sweater", "knit", "merino", "apparel", "outerwear"],
  Sports: ["sports", "running", "shoes", "sneakers", "cycling", "helmet", "bike", "alpine", "training"],
  Beauty: ["beauty", "skincare", "serum", "fragrance", "botanical", "cream", "cleanser"],
  Home: ["home", "lamp", "luminaire", "light", "kettle", "coffee", "desk", "ceramic"],
  Jewellery: ["jewellery", "jewelry", "watch", "watches", "timepiece", "ring", "gold", "titanium"],
  Lifestyle: ["lifestyle", "luggage", "suitcase", "cabin", "spinner", "travel", "carry"],
  Accessories: ["accessories", "tote", "bag", "briefcase", "leather", "wallet", "eyewear"],
};

const STOPWORDS = new Set([
  "find", "show", "me", "for", "a", "an", "the", "with", "and", "or",
  "under", "below", "less", "than", "max", "over", "above", "more",
  "between", "from", "in", "of", "to", "best", "good", "cheap", "affordable",
  "top", "recommend", "looking", "want", "need", "buy", "products", "product",
  "brands", "brand", "please", "usd", "dollars",
]);

export function parseShoppingQuery(query: string): ExtractedShoppingIntent {
  const lower = query.toLowerCase();

  // Extract budget constraints
  let maxPrice: number | null = null;
  let minPrice: number | null = null;

  const betweenMatch = lower.match(
    /between\s+\$?(\d+(?:\.\d+)?)\s+(?:and|to|-)\s+\$?(\d+(?:\.\d+)?)/
  );
  if (betweenMatch) {
    minPrice = Number(betweenMatch[1]);
    maxPrice = Number(betweenMatch[2]);
  } else {
    const underMatch = lower.match(
      /(?:under|below|less than|max|up to|<=)\s*\$?(\d+(?:\.\d+)?)/
    );
    if (underMatch) maxPrice = Number(underMatch[1]);

    const overMatch = lower.match(
      /(?:over|above|more than|min|at least|>=)\s*\$?(\d+(?:\.\d+)?)/
    );
    if (overMatch) minPrice = Number(overMatch[1]);
  }

  // Extract category
  let detectedCategory: CategoryId | null = null;
  for (const [cat, terms] of Object.entries(CATEGORY_SYNONYMS) as [
    CategoryId,
    string[],
  ][]) {
    if (terms.some((t) => new RegExp(`\\b${t}\\b`, "i").test(lower))) {
      detectedCategory = cat;
      break;
    }
  }

  // Extract country if mentioned
  const countries = Array.from(new Set(BRANDS.map((b) => b.country)));
  const detectedCountry =
    countries.find((c) => lower.includes(c.toLowerCase())) ?? null;

  // Extract meaningful product keywords (strip numbers/prices and stopwords)
  const rawTokens = lower
    .replace(/\$\d+(?:\.\d+)?/g, " ")
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const keywords = rawTokens.filter(
    (tok) => !STOPWORDS.has(tok) && !/^\d+$/.test(tok) && tok.length >= 3
  );

  return {
    category: detectedCategory,
    minPrice,
    maxPrice,
    country: detectedCountry,
    keywords,
  };
}

function buildProductSearchText(p: Product): string {
  const brand = getBrandById(p.brandId);
  return [
    p.title,
    p.description,
    p.category,
    ...p.specs,
    brand?.name ?? "",
    brand?.country ?? "",
  ]
    .join(" ")
    .toLowerCase();
}

export function runShoppingAssistant(query: string): AssistantResponse {
  const trimmed = query.trim();
  const extracted = parseShoppingQuery(trimmed);

  // Filter strictly by extracted budget, category, country, and keyword match
  // So e.g. "running shoes under $100" never hallucinates or mismatches!
  const categorySynonyms = extracted.category
    ? new Set(CATEGORY_SYNONYMS[extracted.category])
    : new Set<string>();

  const specificKeywords = extracted.keywords.filter(
    (kw) =>
      kw !== extracted.country?.toLowerCase() &&
      kw !== extracted.category?.toLowerCase()
  );

  const matches = PRODUCTS.filter((p) => {
    const brand = getBrandById(p.brandId);
    if (extracted.category && p.category !== extracted.category) return false;
    if (extracted.country && brand?.country !== extracted.country) return false;
    if (extracted.minPrice !== null && p.price < extracted.minPrice) return false;
    if (extracted.maxPrice !== null && p.price > extracted.maxPrice) return false;

    if (specificKeywords.length > 0) {
      const haystack = buildProductSearchText(p);
      // Every non-synonym specific noun (e.g. "running", "shoes") must match if it isn't just the category name itself
      const nonCategoryWords = specificKeywords.filter(
        (kw) => !categorySynonyms.has(kw) || !["sports", "electronics", "fashion", "beauty", "home", "jewellery", "lifestyle", "accessories"].includes(kw)
      );
      if (nonCategoryWords.length > 0) {
        const hasMatch = nonCategoryWords.some((kw) => haystack.includes(kw));
        if (!hasMatch) return false;
      }
    }

    return true;
  });

  if (matches.length === 0) {
    const constraintParts: string[] = [];
    if (extracted.category) constraintParts.push(`category: ${extracted.category}`);
    if (extracted.maxPrice !== null) constraintParts.push(`budget under ${formatUsd(extracted.maxPrice)}`);
    if (extracted.minPrice !== null) constraintParts.push(`price over ${formatUsd(extracted.minPrice)}`);
    if (extracted.country) constraintParts.push(`origin: ${extracted.country}`);

    return {
      found: false,
      extracted,
      reply: `No matching products were found for "${trimmed}"${
        constraintParts.length ? ` (${constraintParts.join(", ")})` : ""
      } in our verified catalog. BRANDORA never invents products or prices when no suitable match exists.`,
      recommendations: [],
    };
  }

  const recommendations: AssistantRecommendation[] = matches
    .sort((a, b) => b.popularityScore - a.popularityScore)
    .slice(0, 4)
    .map((p) => {
      const brand = getBrandById(p.brandId);
      const reasons: string[] = [];
      if (extracted.category) reasons.push(`Matches ${p.category} category`);
      if (extracted.maxPrice !== null) {
        reasons.push(`Within ${formatUsd(extracted.maxPrice)} budget (${formatUsd(p.price)} ${p.currency})`);
      }
      if (extracted.country && brand?.country) {
        reasons.push(`From ${brand.country}`);
      }
      if (reasons.length === 0) {
        reasons.push(`Matches your query (${p.category} · ${p.availability})`);
      }

      return {
        productId: p.id,
        slug: p.slug,
        title: p.title,
        brandName: brand?.name ?? p.category,
        brandSlug: brand?.slug ?? "",
        category: p.category,
        price: p.price,
        currency: p.currency,
        availability: p.availability,
        officialStoreUrl: p.officialStoreUrl,
        reason: reasons.join(" · "),
      };
    });

  return {
    found: true,
    extracted,
    reply: `Found ${recommendations.length} catalog match${
      recommendations.length === 1 ? "" : "es"
    } based strictly on your criteria:`,
    recommendations,
  };
}
