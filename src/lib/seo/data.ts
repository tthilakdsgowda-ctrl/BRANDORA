import { createSupabaseServerClient } from "@/lib/supabase/server";
import { BRANDS, CATEGORIES, PRODUCTS } from "@/data/catalog";
import {
  BUILTIN_EDITORIAL_GUIDES,
  CORE_CATEGORY_SLUGS,
  COUNTRY_SEO_TARGETS,
  type CountrySeoTarget,
  type EditorialGuide,
} from "@/lib/seo/config";
import type { Brand, Product } from "@/types/brandora";

export async function getPublicApprovedBrands(): Promise<Brand[]> {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data } = await supabase
      .from("brands")
      .select(
        "id, slug, name, tagline, description, country, founded_year, official_url, approval_status, is_verified, is_trending, created_at"
      )
      .eq("approval_status", "approved")
      .order("created_at", { ascending: false })
      .limit(200);

    if (data && data.length > 0) {
      return data.map((b, idx) => ({
        id: b.id,
        slug: b.slug,
        name: b.name,
        tagline: b.tagline ?? "",
        description: b.description ?? "",
        category: "Lifestyle",
        country: b.country,
        founded: String(b.founded_year ?? 2024),
        officialUrl: b.official_url,
        productCount: 0,
        followerCount: 0,
        sampleVerified: Boolean(b.is_verified),
        isTrending: Boolean(b.is_trending),
        isFeatured: idx < 4,
        isNew: true,
        isEmerging: false,
        isSponsored: false,
        monogram: b.name.slice(0, 2).toUpperCase(),
        accentColor: "#315CF5",
        coverGradient: "from-[#111827] to-[#315CF5]",
      }));
    }
  }
  return BRANDS;
}

export async function getPublicPublishedProducts(): Promise<Product[]> {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data } = await supabase
      .from("products")
      .select(
        "id, brand_id, slug, title, description, price_cents, currency, availability, official_store_url, listing_status, is_trending, created_at, brands(id, name, slug), categories(name)"
      )
      .eq("listing_status", "published")
      .order("created_at", { ascending: false })
      .limit(300);

    if (data && data.length > 0) {
      return data.map((p) => {
        const brandRel = p.brands as unknown as { id?: string; name?: string } | null;
        const catRel = p.categories as unknown as { name?: string } | null;
        return {
          id: p.id,
          slug: p.slug,
          brandId: p.brand_id,
          title: p.title,
          description: p.description ?? "",
          category: (catRel?.name as Product["category"]) ?? "Lifestyle",
          price: Number(((p.price_cents ?? 0) / 100).toFixed(2)),
          currency: (p.currency as "USD" | "EUR" | "GBP") ?? "USD",
          availability:
            p.availability === "out_of_stock"
              ? "Out of Stock"
              : p.availability === "limited"
              ? "Limited Edition"
              : "In Stock",
          officialStoreUrl: p.official_store_url,
          rating: 0,
          reviewCount: 0,
          artType: "watch",
          specs: [],
          isTrending: Boolean(p.is_trending),
          createdAt: String(p.created_at).slice(0, 10),
          offers: [
            {
              id: `offer-${p.id}`,
              merchant: brandRel?.name ?? "Official Brand",
              type: "Official Store",
              price: Number(((p.price_cents ?? 0) / 100).toFixed(2)),
              currency: (p.currency as "USD" | "EUR" | "GBP") ?? "USD",
              availability:
                p.availability === "out_of_stock" ? "Out of Stock" : "In Stock",
              url: p.official_store_url,
              variantSku: p.slug.toUpperCase(),
              variantLabel: "Standard",
              lastUpdatedAt: String(p.created_at),
            },
          ],
        };
      });
    }
  }
  return PRODUCTS;
}

export async function getCategorySeoData(slug: string) {
  const norm = slug.trim().toLowerCase();
  const coreMatch = CORE_CATEGORY_SLUGS.find((c) => c.slug === norm);
  const catMeta = CATEGORIES.find(
    (c) => c.id.toLowerCase() === norm || c.name.toLowerCase() === norm
  );
  const categoryName = coreMatch?.name ?? catMeta?.name;
  if (!categoryName) return null;

  const [allBrands, allProducts] = await Promise.all([
    getPublicApprovedBrands(),
    getPublicPublishedProducts(),
  ]);

  const brands = allBrands.filter(
    (b) => b.category.toLowerCase() === categoryName.toLowerCase()
  );
  const products = allProducts.filter(
    (p) => p.category.toLowerCase() === categoryName.toLowerCase()
  );

  return {
    slug: norm,
    name: categoryName,
    description:
      catMeta?.description ??
      `Explore approved ${categoryName} brands, curated products, and verified merchant offers on BRANDORA.`,
    brands,
    products,
  };
}

export async function getCountrySeoData(slug: string) {
  const norm = slug.trim().toLowerCase();
  const target: CountrySeoTarget | undefined = COUNTRY_SEO_TARGETS.find(
    (t) => t.slug === norm
  );

  const [allBrands, allProducts] = await Promise.all([
    getPublicApprovedBrands(),
    getPublicPublishedProducts(),
  ]);

  const countryName =
    target?.countryName ??
    norm
      .replace(/-brands$/, "")
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");

  const brands = allBrands.filter(
    (b) => b.country.toLowerCase() === countryName.toLowerCase()
  );
  const brandIds = new Set(brands.map((b) => b.id));
  const products = allProducts.filter((p) => brandIds.has(p.brandId));

  if (!target && brands.length === 0) {
    return null;
  }

  return {
    slug: norm,
    title: target?.title ?? `${countryName} Brands`,
    countryName,
    currency: target?.currency ?? "USD",
    hreflang: target?.hreflang ?? "en",
    languageLabel: target?.languageLabel ?? "English",
    description:
      target?.description ??
      `Discover verified ${countryName} brands, official websites, and product collections on BRANDORA.`,
    brands,
    products,
  };
}

export async function getEditorialGuides(): Promise<EditorialGuide[]> {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data } = await supabase
      .from("platform_content")
      .select("id, content_type, title, subtitle, body, created_at, updated_at")
      .in("content_type", ["editorial", "collection"])
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(25);

    if (data && data.length > 0) {
      const dbArticles: EditorialGuide[] = data.map((row) => ({
        slug: row.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, ""),
        title: row.title,
        metaTitle: `${row.title} | BRANDORA Guides`,
        metaDescription:
          row.subtitle ||
          row.body.slice(0, 150) ||
          "Editorial discovery guide on BRANDORA.",
        categoryLabel:
          row.content_type === "collection" ? "Category Guide" : "Article",
        publishedAt: String(row.created_at).slice(0, 10),
        updatedAt: String(row.updated_at).slice(0, 10),
        author: "BRANDORA Editorial Team",
        summary: row.subtitle || row.body.slice(0, 180),
        sections: [{ heading: row.title, body: row.body || row.subtitle }],
        relatedLinks: [
          { label: "Explore Brands", href: "/brands" },
          { label: "Browse Products", href: "/products" },
        ],
      }));
      return [...dbArticles, ...BUILTIN_EDITORIAL_GUIDES];
    }
  }
  return BUILTIN_EDITORIAL_GUIDES;
}

export async function getEditorialGuideBySlug(
  slug: string
): Promise<EditorialGuide | null> {
  const list = await getEditorialGuides();
  return list.find((g) => g.slug === slug) ?? null;
}
