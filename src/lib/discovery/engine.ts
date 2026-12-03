import { BRANDS, CATEGORIES, PRODUCTS, getBrandById } from "@/data/catalog";
import type { Brand, Product } from "@/types/brandora";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCached, setCached } from "@/lib/discovery/cache";

export type DiscoverySort =
  | "relevance"
  | "price-asc"
  | "price-desc"
  | "popularity"
  | "newest";

export interface DiscoverySearchParams {
  q?: string;
  category?: string;
  country?: string;
  brandId?: string;
  minPrice?: number;
  maxPrice?: number;
  availability?: string;
  minRating?: number;
  verifiedOnly?: boolean;
  sort?: DiscoverySort;
  page?: number;
  limit?: number;
}

export interface DiscoverySearchResult {
  brands: Brand[];
  products: Product[];
  totalBrands: number;
  totalProducts: number;
  page: number;
  limit: number;
  totalPages: number;
  source: "supabase" | "sample_catalog";
  cached: boolean;
}

/**
 * Transparent organic ranking score for brands:
 * Combines engagementScore (70%) + listing completeness (30%).
 * Paid ad spend or SPONSORED status NEVER boosts organic score.
 */
export function computeBrandDiscoveryScore(brand: Brand): number {
  return Math.round(
    brand.engagementScore * 0.7 + brand.completenessScore * 0.3
  );
}

/**
 * Transparent organic ranking score for products:
 * Combines popularityScore (65%) + verified rating signal (35%).
 */
export function computeProductDiscoveryScore(product: Product): number {
  return Math.round(
    product.popularityScore * 0.65 + (product.rating / 5) * 100 * 0.35
  );
}

function relevanceScoreBrand(brand: Brand, q: string): number {
  if (!q) return computeBrandDiscoveryScore(brand);
  const lq = q.toLowerCase();
  let score = 0;
  if (brand.name.toLowerCase() === lq) score += 100;
  else if (brand.name.toLowerCase().startsWith(lq)) score += 70;
  else if (brand.name.toLowerCase().includes(lq)) score += 45;
  if (brand.country.toLowerCase().includes(lq)) score += 30;
  if (brand.category.toLowerCase().includes(lq)) score += 25;
  if ((brand.tagline + " " + brand.description).toLowerCase().includes(lq)) {
    score += 15;
  }
  return score + computeBrandDiscoveryScore(brand) * 0.1;
}

function relevanceScoreProduct(product: Product, q: string): number {
  if (!q) return computeProductDiscoveryScore(product);
  const lq = q.toLowerCase();
  const brand = getBrandById(product.brandId);
  let score = 0;
  if (product.title.toLowerCase() === lq) score += 100;
  else if (product.title.toLowerCase().startsWith(lq)) score += 70;
  else if (product.title.toLowerCase().includes(lq)) score += 45;
  if (product.category.toLowerCase().includes(lq)) score += 25;
  if (brand && brand.name.toLowerCase().includes(lq)) score += 25;
  if (product.description.toLowerCase().includes(lq)) score += 15;
  return score + computeProductDiscoveryScore(product) * 0.1;
}

export async function executeDiscoverySearch(
  rawParams: DiscoverySearchParams
): Promise<DiscoverySearchResult> {
  const q = (rawParams.q ?? "").trim();
  const category = rawParams.category && rawParams.category !== "All" ? rawParams.category : undefined;
  const country = rawParams.country && rawParams.country !== "All" ? rawParams.country : undefined;
  const brandId = rawParams.brandId && rawParams.brandId !== "All" ? rawParams.brandId : undefined;
  const availability = rawParams.availability && rawParams.availability !== "All" ? rawParams.availability : undefined;
  const minPrice = typeof rawParams.minPrice === "number" && !Number.isNaN(rawParams.minPrice) ? rawParams.minPrice : undefined;
  const maxPrice = typeof rawParams.maxPrice === "number" && !Number.isNaN(rawParams.maxPrice) ? rawParams.maxPrice : undefined;
  const minRating = typeof rawParams.minRating === "number" && !Number.isNaN(rawParams.minRating) ? rawParams.minRating : undefined;
  const verifiedOnly = Boolean(rawParams.verifiedOnly);
  const sort: DiscoverySort = rawParams.sort ?? "relevance";
  const page = Math.max(1, rawParams.page ?? 1);
  const limit = Math.min(48, Math.max(1, rawParams.limit ?? 12));

  const cacheKey = JSON.stringify({
    q, category, country, brandId, availability,
    minPrice, maxPrice, minRating, verifiedOnly, sort, page, limit,
  });

  const cached = getCached<DiscoverySearchResult>(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  // Try live Supabase PostgreSQL search if configured and populated
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    try {
      let brandQuery = supabase
        .from("brands")
        .select("*")
        .eq("approval_status", "approved");

      if (country) brandQuery = brandQuery.eq("country", country);
      if (verifiedOnly) brandQuery = brandQuery.eq("is_verified", true);
      if (q) {
        brandQuery = brandQuery.or(
          `name.ilike.%${q}%,tagline.ilike.%${q}%,description.ilike.%${q}%,country.ilike.%${q}%`
        );
      }

      const { data: dbBrands } = await brandQuery.limit(24);
      if (dbBrands && dbBrands.length > 0) {
        let prodQuery = supabase
          .from("products")
          .select("*, brands!inner(id, slug, name, country, approval_status, is_verified)")
          .eq("listing_status", "published")
          .eq("brands.approval_status", "approved");

        if (brandId) prodQuery = prodQuery.eq("brand_id", brandId);
        if (minPrice !== undefined) prodQuery = prodQuery.gte("price_cents", Math.round(minPrice * 100));
        if (maxPrice !== undefined) prodQuery = prodQuery.lte("price_cents", Math.round(maxPrice * 100));
        if (q) prodQuery = prodQuery.or(`title.ilike.%${q}%,description.ilike.%${q}%`);

        const { data: dbProducts } = await prodQuery.limit(limit);
        if (dbProducts) {
          // If live DB has records, map them; otherwise fall through to sample catalog
          const mappedBrands: Brand[] = dbBrands.map((b) => ({
            id: b.id,
            slug: b.slug,
            name: b.name,
            monogram: b.name.slice(0, 2).toUpperCase(),
            accent: "#315CF5",
            country: b.country,
            category: "Fashion",
            founded: String(b.founded_year ?? "2024"),
            tagline: b.tagline ?? "",
            description: b.description ?? "",
            officialUrl: b.official_url,
            sampleVerified: Boolean(b.is_verified),
            isTrending: Boolean(b.is_trending),
            isNew: false,
            isEmerging: false,
            isFeatured: false,
            engagementScore: 80,
            completenessScore: 90,
            isSponsored: false,
            followers: "—",
            coverGradient: "from-[#161A23] to-[#27314A]",
            social: { instagram: "https://instagram.com", x: "https://x.com", linkedin: "https://linkedin.com" },
          }));

          const mappedProducts: Product[] = dbProducts.map((p) => ({
            id: p.id,
            slug: p.slug,
            title: p.title,
            brandId: p.brand_id,
            category: "Fashion",
            price: Math.round(p.price_cents / 100),
            originalPrice: p.original_price_cents ? Math.round(p.original_price_cents / 100) : null,
            currency: "USD",
            officialStoreUrl: p.official_store_url,
            availability: "In Stock",
            rating: 4.8,
            reviewCount: 0,
            popularityScore: 80,
            createdAt: p.created_at,
            isFeatured: Boolean(p.is_featured),
            isTrending: Boolean(p.is_trending),
            isNew: false,
            artType: "headphones",
            description: p.description ?? "",
            specs: Array.isArray(p.specs) ? p.specs : [],
            offers: [],
          }));

          const dbResult: DiscoverySearchResult = {
            brands: mappedBrands,
            products: mappedProducts,
            totalBrands: mappedBrands.length,
            totalProducts: mappedProducts.length,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(mappedProducts.length / limit)),
            source: "supabase",
            cached: false,
          };
          setCached(cacheKey, dbResult);
          return dbResult;
        }
      }
    } catch {
      // Fallback cleanly to deterministic catalog engine if DB tables are empty/unmigrated.
    }
  }

  // Deterministic Global Discovery Query on Catalog
  const lq = q.toLowerCase();

  let matchedBrands = BRANDS.filter((b) => {
    if (verifiedOnly && !b.sampleVerified) return false;
    if (category && b.category !== category) return false;
    if (country && b.country !== country) return false;
    if (brandId && b.id !== brandId) return false;
    if (!lq) return true;
    return (
      b.name.toLowerCase().includes(lq) ||
      b.category.toLowerCase().includes(lq) ||
      b.country.toLowerCase().includes(lq) ||
      b.tagline.toLowerCase().includes(lq) ||
      b.description.toLowerCase().includes(lq)
    );
  });

  matchedBrands = [...matchedBrands].sort((a, b) => {
    if (sort === "popularity") {
      return computeBrandDiscoveryScore(b) - computeBrandDiscoveryScore(a);
    }
    if (sort === "newest") {
      return Number(b.founded) - Number(a.founded);
    }
    return relevanceScoreBrand(b, q) - relevanceScoreBrand(a, q);
  });

  let matchedProducts = PRODUCTS.filter((p) => {
    const brand = getBrandById(p.brandId);
    if (verifiedOnly && !brand?.sampleVerified) return false;
    if (category && p.category !== category) return false;
    if (country && brand?.country !== country) return false;
    if (brandId && p.brandId !== brandId) return false;
    if (availability && p.availability !== availability) return false;
    if (minPrice !== undefined && p.price < minPrice) return false;
    if (maxPrice !== undefined && p.price > maxPrice) return false;
    if (minRating !== undefined && p.rating < minRating) return false;
    if (!lq) return true;
    return (
      p.title.toLowerCase().includes(lq) ||
      p.description.toLowerCase().includes(lq) ||
      p.category.toLowerCase().includes(lq) ||
      p.specs.some((s) => s.toLowerCase().includes(lq)) ||
      (brand?.name.toLowerCase().includes(lq) ?? false) ||
      (brand?.country.toLowerCase().includes(lq) ?? false)
    );
  });

  matchedProducts = [...matchedProducts].sort((a, b) => {
    if (sort === "price-asc") return a.price - b.price;
    if (sort === "price-desc") return b.price - a.price;
    if (sort === "popularity") {
      return computeProductDiscoveryScore(b) - computeProductDiscoveryScore(a);
    }
    if (sort === "newest") {
      return b.createdAt.localeCompare(a.createdAt);
    }
    return relevanceScoreProduct(b, q) - relevanceScoreProduct(a, q);
  });

  const start = (page - 1) * limit;
  const pagedProducts = matchedProducts.slice(start, start + limit);
  const pagedBrands = matchedBrands.slice(start, start + limit);

  const result: DiscoverySearchResult = {
    brands: pagedBrands,
    products: pagedProducts,
    totalBrands: matchedBrands.length,
    totalProducts: matchedProducts.length,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(matchedProducts.length / limit)),
    source: "sample_catalog",
    cached: false,
  };

  setCached(cacheKey, result);
  return result;
}

export interface SearchSuggestion {
  type: "brand" | "product" | "category" | "country";
  label: string;
  subtitle: string;
  href: string;
}

export function getSearchSuggestions(rawQuery: string): SearchSuggestion[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const suggestions: SearchSuggestion[] = [];

  for (const b of BRANDS) {
    if (
      b.name.toLowerCase().includes(q) ||
      b.country.toLowerCase().includes(q)
    ) {
      suggestions.push({
        type: "brand",
        label: b.name,
        subtitle: `Brand · ${b.country} · ${b.category}`,
        href: `/brands/${b.slug}`,
      });
    }
  }

  for (const p of PRODUCTS) {
    if (p.title.toLowerCase().includes(q)) {
      const b = getBrandById(p.brandId);
      suggestions.push({
        type: "product",
        label: p.title,
        subtitle: `Product · ${b?.name ?? p.category} · $${p.price}`,
        href: `/products/${p.slug}`,
      });
    }
  }

  for (const c of CATEGORIES) {
    if (c.name.toLowerCase().includes(q)) {
      suggestions.push({
        type: "category",
        label: c.name,
        subtitle: "Category",
        href: `/categories?cat=${encodeURIComponent(c.id)}`,
      });
    }
  }

  const countries = Array.from(new Set(BRANDS.map((b) => b.country)));
  for (const country of countries) {
    if (country.toLowerCase().includes(q)) {
      suggestions.push({
        type: "country",
        label: country,
        subtitle: "Filter brands & products by country",
        href: `/search?country=${encodeURIComponent(country)}`,
      });
    }
  }

  return suggestions.slice(0, 8);
}
