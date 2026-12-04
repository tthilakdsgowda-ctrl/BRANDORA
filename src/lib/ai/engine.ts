import type { SupabaseClient } from "@supabase/supabase-js";
import { BRANDS, PRODUCTS, getBrandById } from "@/data/catalog";
import type { CategoryId } from "@/types/brandora";
import { validateAiTextOutput } from "@/lib/ai/safety";

export interface ExtractedNlIntent {
  category: CategoryId | null;
  brandName: string | null;
  alternativeToBrand: string | null;
  country: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  currency: "USD" | "INR" | "GBP" | "EUR" | "JPY";
  attributes: string[];
  preferences: string[];
  keywords: string[];
}

export interface GroundedProductMatch {
  productId: string;
  slug: string;
  title: string;
  brandName: string;
  brandSlug: string;
  brandCountry: string;
  category: string;
  price: number;
  currency: string;
  availability: string;
  imageUrl: string | null;
  productPath: string;
  officialStoreUrl: string;
  isSponsored: boolean;
  reason: string;
}

export interface GroundedBrandMatch {
  brandId: string;
  slug: string;
  name: string;
  country: string;
  tagline: string;
  officialUrl: string;
  isVerified: boolean;
  isSponsored: boolean;
}

const CATEGORY_SYNONYMS: Record<CategoryId, string[]> = {
  Electronics: ["electronics", "headphone", "headphones", "earbuds", "audio", "speaker", "dac", "usb", "tech"],
  Fashion: ["fashion", "coat", "trench", "jacket", "sweater", "knit", "merino", "apparel", "outerwear", "clothing"],
  Sports: ["sports", "running", "shoes", "sneakers", "cycling", "helmet", "bike", "alpine", "training"],
  Beauty: ["beauty", "skincare", "serum", "fragrance", "botanical", "cream", "cleanser", "cosmetics"],
  Home: ["home", "lamp", "luminaire", "light", "kettle", "coffee", "desk", "ceramic", "furniture"],
  Jewellery: ["jewellery", "jewelry", "watch", "watches", "timepiece", "ring", "gold", "titanium"],
  Lifestyle: ["lifestyle", "luggage", "suitcase", "cabin", "spinner", "travel", "carry"],
  Accessories: ["accessories", "tote", "bag", "briefcase", "leather", "wallet", "eyewear"],
};

const KNOWN_COUNTRIES = [
  "India",
  "United States",
  "Japan",
  "United Kingdom",
  "Germany",
  "Denmark",
  "Switzerland",
  "France",
  "Italy",
  "South Korea",
];

const ATTRIBUTE_TERMS = [
  "leather",
  "titanium",
  "cotton",
  "merino",
  "wireless",
  "waterproof",
  "ceramic",
  "organic",
  "botanical",
  "running",
  "minimalist",
  "lightweight",
  "aluminum",
  "noise-cancelling",
];

const PREFERENCE_TERMS = [
  "premium",
  "luxury",
  "affordable",
  "budget",
  "sustainable",
  "verified",
  "travel",
  "durable",
];

const STOPWORDS = new Set([
  "find", "show", "me", "for", "a", "an", "the", "with", "and", "or",
  "under", "below", "less", "than", "max", "over", "above", "more",
  "between", "from", "in", "of", "to", "best", "good", "cheap",
  "top", "recommend", "looking", "want", "need", "buy", "products", "product",
  "brands", "brand", "please", "alternatives", "alternative", "similar",
]);

export function parseNaturalLanguageQuery(
  query: string,
  overrides?: Partial<ExtractedNlIntent>
): ExtractedNlIntent {
  const lower = query.toLowerCase();

  // Currency detection
  let currency: ExtractedNlIntent["currency"] = overrides?.currency ?? "USD";
  if (/₹|\binr\b|\brupees?\b/.test(lower)) currency = "INR";
  else if (/£|\bgbp\b|\bpounds?\b/.test(lower)) currency = "GBP";
  else if (/€|\beur\b|\beuros?\b/.test(lower)) currency = "EUR";
  else if (/¥|\bjpy\b|\byen\b/.test(lower)) currency = "JPY";

  // Budget extraction
  let minPrice: number | null = overrides?.minPrice ?? null;
  let maxPrice: number | null = overrides?.maxPrice ?? null;
  if (minPrice === null && maxPrice === null) {
    const betweenMatch = lower.match(
      /between\s+[$₹£€¥]?(\d+(?:\.\d+)?)\s+(?:and|to|-)\s+[$₹£€¥]?(\d+(?:\.\d+)?)/
    );
    if (betweenMatch) {
      minPrice = Number(betweenMatch[1]);
      maxPrice = Number(betweenMatch[2]);
    } else {
      const underMatch = lower.match(
        /(?:under|below|less than|max|up to|<=)\s*[$₹£€¥]?(\d+(?:\.\d+)?)/
      );
      if (underMatch) maxPrice = Number(underMatch[1]);
      const overMatch = lower.match(
        /(?:over|above|more than|min|at least|>=)\s*[$₹£€¥]?(\d+(?:\.\d+)?)/
      );
      if (overMatch) minPrice = Number(overMatch[1]);
    }
  }

  // Category detection
  let category: CategoryId | null = overrides?.category ?? null;
  if (!category) {
    for (const [cat, terms] of Object.entries(CATEGORY_SYNONYMS) as [CategoryId, string[]][]) {
      if (terms.some((t) => new RegExp(`\\b${t}\\b`, "i").test(lower))) {
        category = cat;
        break;
      }
    }
  }

  // Country detection
  let country: string | null = overrides?.country ?? null;
  if (!country) {
    country = KNOWN_COUNTRIES.find((c) => lower.includes(c.toLowerCase())) ?? null;
    if (!country && /\busa\b|\bus\b|\bamerican\b/.test(lower)) country = "United States";
    if (!country && /\buk\b|\bbritish\b/.test(lower)) country = "United Kingdom";
    if (!country && /\bindian\b/.test(lower)) country = "India";
    if (!country && /\bjapanese\b/.test(lower)) country = "Japan";
    if (!country && /\bgerman\b/.test(lower)) country = "Germany";
  }

  // Alternative-to-brand detection
  let alternativeToBrand: string | null = overrides?.alternativeToBrand ?? null;
  if (!alternativeToBrand) {
    const altMatch = query.match(/alternatives?\s+to\s+([a-z0-9&\s-]{2,40})/i);
    if (altMatch) alternativeToBrand = altMatch[1].trim();
  }

  // Direct brand name mention check against known catalog (DB matching adds dynamic match too)
  let brandName: string | null = overrides?.brandName ?? null;
  if (!brandName && !alternativeToBrand) {
    const matched = BRANDS.find((b) => lower.includes(b.name.toLowerCase()));
    if (matched) brandName = matched.name;
  }

  const attributes = ATTRIBUTE_TERMS.filter((a) => new RegExp(`\\b${a}\\b`, "i").test(lower));
  const preferences = PREFERENCE_TERMS.filter((p) => new RegExp(`\\b${p}\\b`, "i").test(lower));

  const tokens = lower
    .replace(/[$₹£€¥]\d+(?:\.\d+)?/g, " ")
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !STOPWORDS.has(tok) && !/^\d+$/.test(tok));

  return {
    category,
    brandName,
    alternativeToBrand,
    country,
    minPrice,
    maxPrice,
    currency,
    attributes,
    preferences,
    keywords: Array.from(new Set(tokens)),
  };
}

export async function searchGroundedCatalog(
  supabase: SupabaseClient | null,
  intent: ExtractedNlIntent,
  limit = 6
): Promise<{
  products: GroundedProductMatch[];
  alternativeBrands: GroundedBrandMatch[];
  source: "database" | "sample_catalog";
}> {
  if (supabase) {
    try {
      let bQuery = supabase
        .from("brands")
        .select("id, slug, name, country, tagline, official_url, is_verified")
        .eq("approval_status", "approved");

      if (intent.country) bQuery = bQuery.ilike("country", `%${intent.country}%`);
      if (intent.brandName) bQuery = bQuery.ilike("name", `%${intent.brandName}%`);

      const { data: dbBrands } = await bQuery.limit(25);

      let pQuery = supabase
        .from("products")
        .select(
          "id, slug, title, description, price_cents, currency, availability, official_store_url, specs, categories(name), brands!inner(id, slug, name, country, approval_status, official_url, is_verified), product_images(storage_path)"
        )
        .eq("listing_status", "published")
        .eq("brands.approval_status", "approved");

      if (intent.minPrice !== null) pQuery = pQuery.gte("price_cents", Math.round(intent.minPrice * 100));
      if (intent.maxPrice !== null) pQuery = pQuery.lte("price_cents", Math.round(intent.maxPrice * 100));
      if (intent.country) pQuery = pQuery.ilike("brands.country", `%${intent.country}%`);

      const { data: dbProducts } = await pQuery.limit(40);

      if ((dbBrands && dbBrands.length > 0) || (dbProducts && dbProducts.length > 0)) {
        const mappedProducts: GroundedProductMatch[] = [];
        for (const p of dbProducts ?? []) {
          const bRel = Array.isArray(p.brands) ? p.brands[0] : p.brands;
          const cRel = Array.isArray(p.categories) ? p.categories[0] : p.categories;
          const imgs = Array.isArray(p.product_images) ? p.product_images : [];
          const categoryName = (cRel as { name?: string } | null)?.name ?? "General";
          if (intent.category && categoryName.toLowerCase() !== intent.category.toLowerCase()) {
            continue;
          }
          const haystack = `${p.title} ${p.description} ${categoryName} ${(bRel as { name?: string })?.name ?? ""}`.toLowerCase();
          if (
            intent.attributes.length > 0 &&
            !intent.attributes.some((a) => haystack.includes(a))
          ) {
            continue;
          }
          mappedProducts.push({
            productId: p.id,
            slug: p.slug,
            title: p.title,
            brandName: (bRel as { name?: string })?.name ?? "Verified Brand",
            brandSlug: (bRel as { slug?: string })?.slug ?? "",
            brandCountry: (bRel as { country?: string })?.country ?? "",
            category: categoryName,
            price: Number(((p.price_cents ?? 0) / 100).toFixed(2)),
            currency: p.currency ?? "USD",
            availability: p.availability ?? "in_stock",
            imageUrl: (imgs[0] as { storage_path?: string } | undefined)?.storage_path ?? null,
            productPath: `/products/${p.slug}`,
            officialStoreUrl: p.official_store_url,
            isSponsored: false,
            reason: `Database match in ${categoryName}`,
          });
        }

        const altBrands: GroundedBrandMatch[] = (dbBrands ?? [])
          .filter(
            (b) =>
              !intent.alternativeToBrand ||
              b.name.toLowerCase() !== intent.alternativeToBrand.toLowerCase()
          )
          .slice(0, 4)
          .map((b) => ({
            brandId: b.id,
            slug: b.slug,
            name: b.name,
            country: b.country,
            tagline: b.tagline ?? "",
            officialUrl: b.official_url,
            isVerified: Boolean(b.is_verified),
            isSponsored: false,
          }));

        if (mappedProducts.length > 0 || altBrands.length > 0) {
          return {
            products: mappedProducts.slice(0, limit),
            alternativeBrands: altBrands,
            source: "database",
          };
        }
      }
    } catch {
      // Fallback safely when DB schema is unseeded
    }
  }

  // Fallback to sample catalog ONLY when DB returns zero rows or is unconfigured
  const candidateProducts = PRODUCTS.filter((p) => {
    const brand = getBrandById(p.brandId);
    if (intent.category && p.category !== intent.category) return false;
    if (intent.minPrice !== null && p.price < intent.minPrice) return false;
    if (intent.maxPrice !== null && p.price > intent.maxPrice) return false;
    if (intent.country && (!brand || brand.country.toLowerCase() !== intent.country.toLowerCase())) {
      return false;
    }
    if (intent.brandName && (!brand || !brand.name.toLowerCase().includes(intent.brandName.toLowerCase()))) {
      return false;
    }
    const text = `${p.title} ${p.description} ${p.specs.join(" ")}`.toLowerCase();
    if (intent.attributes.length > 0 && !intent.attributes.some((a) => text.includes(a))) {
      return false;
    }
    if (
      !intent.category &&
      intent.keywords.length > 0 &&
      !intent.keywords.some((k) => text.includes(k) || (brand?.name.toLowerCase().includes(k) ?? false))
    ) {
      return false;
    }
    return true;
  }).slice(0, limit);

  const products: GroundedProductMatch[] = candidateProducts.map((p) => {
    const b = getBrandById(p.brandId);
    return {
      productId: p.id,
      slug: p.slug,
      title: p.title,
      brandName: b?.name ?? "BRANDORA Brand",
      brandSlug: b?.slug ?? "",
      brandCountry: b?.country ?? "",
      category: p.category,
      price: p.price,
      currency: p.currency,
      availability: p.availability,
      imageUrl: null,
      productPath: `/products/${p.slug}`,
      officialStoreUrl: p.officialStoreUrl,
      isSponsored: Boolean(p.isSponsored),
      reason: `Matched ${p.category} · ${p.availability}`,
    };
  });

  const altBrands = BRANDS.filter((b) => {
    if (intent.country && b.country.toLowerCase() !== intent.country.toLowerCase()) return false;
    if (intent.category && b.category !== intent.category) return false;
    if (intent.alternativeToBrand && b.name.toLowerCase().includes(intent.alternativeToBrand.toLowerCase())) {
      return false;
    }
    return true;
  })
    .slice(0, 4)
    .map((b) => ({
      brandId: b.id,
      slug: b.slug,
      name: b.name,
      country: b.country,
      tagline: b.tagline,
      officialUrl: b.officialUrl,
      isVerified: Boolean(b.sampleVerified),
      isSponsored: Boolean(b.isSponsored),
    }));

  return { products, alternativeBrands: altBrands, source: "sample_catalog" };
}

export async function findSimilarProducts(
  supabase: SupabaseClient | null,
  productSlugOrId: string,
  limit = 4
): Promise<{
  targetTitle: string | null;
  similar: Array<GroundedProductMatch & { similarityScore: number; sharedTraits: string[] }>;
}> {
  // Check DB first
  if (supabase) {
    const { data: targetDb } = await supabase
      .from("products")
      .select("id, slug, title, description, price_cents, category_id, specs")
      .or(`id.eq.${productSlugOrId},slug.eq.${productSlugOrId}`)
      .maybeSingle();

    if (targetDb) {
      const { data: pool } = await supabase
        .from("products")
        .select(
          "id, slug, title, description, price_cents, currency, availability, official_store_url, specs, category_id, categories(name), brands!inner(slug, name, country, approval_status), product_images(storage_path)"
        )
        .eq("listing_status", "published")
        .eq("brands.approval_status", "approved")
        .neq("id", targetDb.id)
        .limit(50);

      if (pool && pool.length > 0) {
        const targetWords = new Set(
          `${targetDb.title} ${targetDb.description}`.toLowerCase().split(/\W+/).filter((w) => w.length >= 4)
        );
        const scored = pool
          .map((cand) => {
            const bRel = Array.isArray(cand.brands) ? cand.brands[0] : cand.brands;
            const cRel = Array.isArray(cand.categories) ? cand.categories[0] : cand.categories;
            const imgs = Array.isArray(cand.product_images) ? cand.product_images : [];
            let score = 0;
            const traits: string[] = [];
            if (cand.category_id === targetDb.category_id) {
              score += 45;
              traits.push("Same category");
            }
            const priceDiff = Math.abs((cand.price_cents ?? 0) - (targetDb.price_cents ?? 0));
            const maxP = Math.max(100, targetDb.price_cents ?? 100);
            if (priceDiff / maxP <= 0.35) {
              score += 25;
              traits.push("Comparable price tier");
            }
            const candWords = `${cand.title} ${cand.description}`.toLowerCase().split(/\W+/);
            const overlap = candWords.filter((w) => targetWords.has(w));
            if (overlap.length > 0) {
              score += Math.min(30, overlap.length * 6);
              traits.push(`Shared traits (${overlap.slice(0, 2).join(", ")})`);
            }
            return {
              productId: cand.id,
              slug: cand.slug,
              title: cand.title,
              brandName: (bRel as { name?: string })?.name ?? "",
              brandSlug: (bRel as { slug?: string })?.slug ?? "",
              brandCountry: (bRel as { country?: string })?.country ?? "",
              category: (cRel as { name?: string })?.name ?? "General",
              price: Number(((cand.price_cents ?? 0) / 100).toFixed(2)),
              currency: cand.currency ?? "USD",
              availability: cand.availability ?? "in_stock",
              imageUrl: (imgs[0] as { storage_path?: string } | undefined)?.storage_path ?? null,
              productPath: `/products/${cand.slug}`,
              officialStoreUrl: cand.official_store_url,
              isSponsored: false,
              reason: traits.join(" · ") || "Catalog similarity",
              similarityScore: score,
              sharedTraits: traits,
            };
          })
          .sort((a, b) => b.similarityScore - a.similarityScore)
          .slice(0, limit);

        return { targetTitle: targetDb.title, similar: scored };
      }
    }
  }

  // Fallback sample catalog similarity
  const target = PRODUCTS.find(
    (p) => p.id === productSlugOrId || p.slug === productSlugOrId
  );
  if (!target) return { targetTitle: null, similar: [] };

  const targetWords = new Set(
    `${target.title} ${target.description} ${target.specs.join(" ")}`
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length >= 4)
  );

  const scored = PRODUCTS.filter((p) => p.id !== target.id)
    .map((cand) => {
      const b = getBrandById(cand.brandId);
      let score = 0;
      const traits: string[] = [];
      if (cand.category === target.category) {
        score += 45;
        traits.push(`Category: ${cand.category}`);
      }
      if (Math.abs(cand.price - target.price) <= Math.max(40, target.price * 0.35)) {
        score += 25;
        traits.push("Comparable price tier");
      }
      const candWords = `${cand.title} ${cand.description} ${cand.specs.join(" ")}`
        .toLowerCase()
        .split(/\W+/);
      const overlap = candWords.filter((w) => targetWords.has(w));
      if (overlap.length > 0) {
        score += Math.min(30, overlap.length * 6);
        traits.push(`Material/style match (${Array.from(new Set(overlap)).slice(0, 2).join(", ")})`);
      }
      return {
        productId: cand.id,
        slug: cand.slug,
        title: cand.title,
        brandName: b?.name ?? "",
        brandSlug: b?.slug ?? "",
        brandCountry: b?.country ?? "",
        category: cand.category,
        price: cand.price,
        currency: cand.currency,
        availability: cand.availability,
        imageUrl: null,
        productPath: `/products/${cand.slug}`,
        officialStoreUrl: cand.officialStoreUrl,
        isSponsored: Boolean(cand.isSponsored),
        reason: traits.join(" · ") || "Related product",
        similarityScore: score,
        sharedTraits: traits,
      };
    })
    .sort((a, b) => b.similarityScore - a.similarityScore)
    .slice(0, limit);

  return { targetTitle: target.title, similar: scored };
}

export async function generateBrandWritingDraft(input: {
  brandName: string;
  country: string;
  category: string;
  tagline?: string;
  facts?: string;
  tone?: string;
}): Promise<{
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  payload: {
    brandDescription: string;
    brandIntro: string;
    brandStory: string;
    seoTitle: string;
    metaDescription: string;
    socialCopy: string;
  };
}> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";

  if (apiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          response_format: { type: "json_object" },
          temperature: 0.4,
          messages: [
            {
              role: "system",
              content:
                "You write concise, honest ecommerce brand copy for BRANDORA. Never invent certifications, awards, prices, or authenticity guarantees. Return JSON keys: brandDescription, brandIntro, brandStory, seoTitle, metaDescription, socialCopy.",
            },
            {
              role: "user",
              content: JSON.stringify(input),
            },
          ],
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const parsed = JSON.parse(json.choices?.[0]?.message?.content ?? "{}");
        return {
          provider: "openai",
          model,
          promptTokens: json.usage?.prompt_tokens ?? 0,
          completionTokens: json.usage?.completion_tokens ?? 0,
          payload: {
            brandDescription: validateAiTextOutput(String(parsed.brandDescription ?? "")).sanitized,
            brandIntro: validateAiTextOutput(String(parsed.brandIntro ?? "")).sanitized,
            brandStory: validateAiTextOutput(String(parsed.brandStory ?? "")).sanitized,
            seoTitle: validateAiTextOutput(String(parsed.seoTitle ?? "")).sanitized.slice(0, 65),
            metaDescription: validateAiTextOutput(String(parsed.metaDescription ?? "")).sanitized.slice(0, 158),
            socialCopy: validateAiTextOutput(String(parsed.socialCopy ?? "")).sanitized,
          },
        };
      }
    } catch {
      // Graceful fallback to deterministic synthesis
    }
  }

  const factsText = input.facts?.trim() || `${input.category} offerings crafted for international shoppers`;
  return {
    provider: "brandora_template_ai",
    model: "deterministic-writer-v1",
    promptTokens: 0,
    completionTokens: 0,
    payload: {
      brandDescription: `${input.brandName} is a ${input.country}-based ${input.category.toLowerCase()} brand focused on ${factsText}. Discover official releases and connect directly with the brand storefront on BRANDORA.`,
      brandIntro: `Introducing ${input.brandName} (${input.country}) — ${input.tagline || `${input.category} design & craft`}.`,
      brandStory: `Founded in ${input.country}, ${input.brandName} builds ${factsText} with transparent product information for global buyers comparing official brand releases.`,
      seoTitle: `${input.brandName} — Official ${input.country} ${input.category} Brand | BRANDORA`.slice(0, 65),
      metaDescription: `Explore ${input.brandName} (${input.country}) ${input.category.toLowerCase()} products, transparent specifications, and direct official store links on BRANDORA.`.slice(0, 158),
      socialCopy: `Explore ${input.brandName} from ${input.country} on BRANDORA — ${input.tagline || factsText}. Direct official store links available.`,
    },
  };
}

export function categorizeProductDraft(input: {
  title: string;
  description: string;
  specs?: string[];
}): {
  suggestedCategory: CategoryId;
  suggestedSubcategory: string;
  suggestedTags: string[];
  searchKeywords: string[];
  improvedDescription: string;
} {
  const combined = `${input.title} ${input.description} ${(input.specs ?? []).join(" ")}`.toLowerCase();

  let suggestedCategory: CategoryId = "Lifestyle";
  for (const [cat, terms] of Object.entries(CATEGORY_SYNONYMS) as [CategoryId, string[]][]) {
    if (terms.some((t) => new RegExp(`\\b${t}\\b`, "i").test(combined))) {
      suggestedCategory = cat;
      break;
    }
  }

  const matchedTags = Array.from(
    new Set([
      ...ATTRIBUTE_TERMS.filter((a) => combined.includes(a)),
      ...PREFERENCE_TERMS.filter((p) => combined.includes(p)),
    ])
  ).slice(0, 6);

  const keywords = Array.from(
    new Set(
      combined
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !STOPWORDS.has(w))
    )
  ).slice(0, 8);

  const subMap: Record<CategoryId, string> = {
    Electronics: "Personal Audio & Hardware",
    Fashion: "Apparel & Outerwear",
    Beauty: "Skincare & Botanical Formulations",
    Sports: "Athletic & Performance Gear",
    Home: "Lighting & Interior Objects",
    Jewellery: "Horology & Fine Jewellery",
    Lifestyle: "Travel & Everyday Carry",
    Accessories: "Bags, Leather & Eyewear",
  };

  return {
    suggestedCategory,
    suggestedSubcategory: subMap[suggestedCategory],
    suggestedTags: matchedTags.length > 0 ? matchedTags : [suggestedCategory.toLowerCase()],
    searchKeywords: keywords,
    improvedDescription: validateAiTextOutput(
      `${input.title.trim()}: ${input.description.trim()} Categorized under ${suggestedCategory} (${subMap[suggestedCategory]}) for transparent comparison on BRANDORA.`
    ).sanitized,
  };
}
