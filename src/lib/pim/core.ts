import { createHash } from "node:crypto";
import { validateSafeExternalUrl } from "@/lib/security/trust";

export interface QualityWeights {
  title: number;
  sku: number;
  modelNumber: number;
  description: number;
  category: number;
  image: number;
  priceCurrency: number;
  officialUrl: number;
  country: number;
  variations: number;
}

export const DEFAULT_QUALITY_WEIGHTS: QualityWeights = {
  title: 10,
  sku: 10,
  modelNumber: 10,
  description: 15,
  category: 10,
  image: 15,
  priceCurrency: 10,
  officialUrl: 10,
  country: 5,
  variations: 5,
};

export interface ProductQualityEvaluation {
  score: number;
  missingFields: string[];
  suggestions: string[];
  validationStatus: "complete" | "needs_review" | "incomplete";
  authenticityDisclaimer: string;
}

export function computeProductQualityScore(
  product: {
    title?: string | null;
    sku?: string | null;
    model_number?: string | null;
    description?: string | null;
    category_id?: string | null;
    image_url?: string | null;
    price_cents?: number | null;
    currency?: string | null;
    official_store_url?: string | null;
    country_code?: string | null;
    variation_count?: number;
  },
  weights: QualityWeights = DEFAULT_QUALITY_WEIGHTS
): ProductQualityEvaluation {
  let score = 0;
  const missingFields: string[] = [];
  const suggestions: string[] = [];

  if (product.title && product.title.trim().length >= 3) score += weights.title;
  else {
    missingFields.push("title");
    suggestions.push("Provide a descriptive product title (min 3 chars).");
  }

  if (product.sku && product.sku.trim().length >= 2) score += weights.sku;
  else {
    missingFields.push("sku");
    suggestions.push("Add an official SKU for duplicate prevention & inventory sync.");
  }

  if (product.model_number && product.model_number.trim().length >= 2) {
    score += weights.modelNumber;
  } else {
    missingFields.push("model_number");
    suggestions.push("Include manufacturer model number / MPN.");
  }

  if (product.description && product.description.trim().length >= 30) {
    score += weights.description;
  } else {
    missingFields.push("description");
    suggestions.push("Expand product description to at least 30 characters.");
  }

  if (product.category_id) score += weights.category;
  else {
    missingFields.push("category");
    suggestions.push("Assign a primary BRANDORA category.");
  }

  if (product.image_url && product.image_url.trim().startsWith("https://")) {
    score += weights.image;
  } else {
    missingFields.push("image_url");
    suggestions.push("Attach a verified HTTPS product image.");
  }

  if ((product.price_cents ?? 0) > 0 && (product.currency ?? "").length === 3) {
    score += weights.priceCurrency;
  } else {
    missingFields.push("price_currency");
    suggestions.push("Confirm price and 3-letter ISO currency.");
  }

  if (
    product.official_store_url &&
    validateSafeExternalUrl(product.official_store_url).safe
  ) {
    score += weights.officialUrl;
  } else {
    missingFields.push("official_store_url");
    suggestions.push("Provide a safe HTTPS official store URL.");
  }

  if (product.country_code && product.country_code.trim().length >= 2) {
    score += weights.country;
  } else {
    missingFields.push("country_code");
  }

  if ((product.variation_count ?? 0) > 0) score += weights.variations;
  else suggestions.push("Optional: add size/color/model variations if offered.");

  const validationStatus =
    score >= 85 ? "complete" : score >= 55 ? "needs_review" : "incomplete";

  return {
    score: Math.min(100, score),
    missingFields,
    suggestions,
    validationStatus,
    authenticityDisclaimer:
      "Quality score measures catalog data completeness only and is not product authenticity verification.",
  };
}

export interface ValidatedPimProductInput {
  title: string;
  sku: string | null;
  model_number: string | null;
  category: string;
  subcategory: string;
  description: string;
  image_url: string | null;
  image_hash: string | null;
  price_cents: number;
  currency: string;
  availability: "in_stock" | "out_of_stock" | "limited_edition" | "pre_order";
  official_store_url: string;
  country_code: string | null;
  variation?: {
    size: string;
    color: string;
    model_variant: string;
  };
}

const VALID_AVAILABILITIES = new Set([
  "in_stock",
  "out_of_stock",
  "limited_edition",
  "pre_order",
]);

export function validatePimMappedRow(
  mapped: Record<string, string>,
  rowIndex: number
): { valid: boolean; errors: string[]; normalized?: ValidatedPimProductInput } {
  const errors: string[] = [];
  const title = (mapped.title ?? "").trim();
  const sku = (mapped.sku ?? "").trim() || null;
  const modelNumber = (mapped.model_number ?? "").trim() || null;
  const category = (mapped.category ?? "").trim() || "Lifestyle";
  const subcategory = (mapped.subcategory ?? "").trim();
  const description = (mapped.description ?? "").trim();
  const imageUrl = (mapped.image_url ?? "").trim() || null;
  const priceNum = Number((mapped.price ?? "").replace(/[^0-9.]/g, ""));
  const currency = (mapped.currency ?? "USD").trim().toUpperCase().slice(0, 3) || "USD";
  const rawAvail = (mapped.availability ?? "in_stock")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  const availability = (
    VALID_AVAILABILITIES.has(rawAvail) ? rawAvail : "in_stock"
  ) as ValidatedPimProductInput["availability"];
  const officialUrl = (mapped.official_store_url ?? "").trim();
  const countryCode = (mapped.country_code ?? "").trim() || null;

  if (title.length < 2) errors.push(`Row ${rowIndex}: Product name is required (min 2 chars).`);
  if (!Number.isFinite(priceNum) || priceNum < 0) {
    errors.push(`Row ${rowIndex}: Invalid numeric price "${mapped.price ?? ""}".`);
  }
  if (!/^[A-Z]{3}$/.test(currency)) {
    errors.push(`Row ${rowIndex}: Invalid 3-letter currency "${currency}".`);
  }
  const urlCheck = validateSafeExternalUrl(officialUrl);
  if (!urlCheck.safe) {
    errors.push(`Row ${rowIndex}: Official URL invalid (${urlCheck.reason}).`);
  }
  if (imageUrl && !validateSafeExternalUrl(imageUrl).safe) {
    errors.push(`Row ${rowIndex}: Image URL must be a safe public HTTPS link.`);
  }

  if (errors.length > 0) return { valid: false, errors };

  const imageHash = imageUrl
    ? createHash("sha256").update(imageUrl.toLowerCase()).digest("hex").slice(0, 16)
    : null;

  return {
    valid: true,
    errors: [],
    normalized: {
      title,
      sku,
      model_number: modelNumber,
      category,
      subcategory,
      description,
      image_url: imageUrl,
      image_hash: imageHash,
      price_cents: Math.round(priceNum * 100),
      currency,
      availability,
      official_store_url: officialUrl,
      country_code: countryCode,
      variation:
        mapped.size || mapped.color || mapped.model_variant
          ? {
              size: (mapped.size ?? "").trim(),
              color: (mapped.color ?? "").trim(),
              model_variant: (mapped.model_variant ?? "").trim(),
            }
          : undefined,
    },
  };
}

export interface DuplicateMatchCandidate {
  existingProductId: string;
  matchReason: "sku" | "model_number" | "title" | "official_url" | "image_similarity";
  confidenceScore: number;
}

export function detectProductDuplicates(
  candidate: ValidatedPimProductInput,
  existing: Array<{
    id: string;
    sku: string | null;
    model_number: string | null;
    title: string;
    official_store_url: string;
    image_hash: string | null;
  }>
): DuplicateMatchCandidate | null {
  const normTitle = candidate.title.toLowerCase().trim();
  const normUrl = candidate.official_store_url.toLowerCase().replace(/\/+$/, "");

  for (const row of existing) {
    if (candidate.sku && row.sku && candidate.sku.toLowerCase() === row.sku.toLowerCase()) {
      return { existingProductId: row.id, matchReason: "sku", confidenceScore: 98 };
    }
    if (
      candidate.model_number &&
      row.model_number &&
      candidate.model_number.toLowerCase() === row.model_number.toLowerCase()
    ) {
      return { existingProductId: row.id, matchReason: "model_number", confidenceScore: 92 };
    }
    if (row.official_store_url.toLowerCase().replace(/\/+$/, "") === normUrl) {
      return { existingProductId: row.id, matchReason: "official_url", confidenceScore: 88 };
    }
    if (candidate.image_hash && row.image_hash && candidate.image_hash === row.image_hash) {
      return { existingProductId: row.id, matchReason: "image_similarity", confidenceScore: 85 };
    }
    if (row.title.toLowerCase().trim() === normTitle) {
      return { existingProductId: row.id, matchReason: "title", confidenceScore: 80 };
    }
  }
  return null;
}
