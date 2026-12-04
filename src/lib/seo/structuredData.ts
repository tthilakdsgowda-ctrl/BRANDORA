import type { Brand, Product } from "@/types/brandora";
import type { EditorialGuide } from "@/lib/seo/config";
import { getSiteUrl } from "@/lib/seo/config";

export function buildOrganizationSchema() {
  const baseUrl = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "BRANDORA",
    url: baseUrl,
    logo: `${baseUrl}/logos/app-icon.svg`,
    description:
      "Global brand discovery and shopping platform connecting customers with verified brands and official stores.",
  };
}

export function buildWebSiteSchema() {
  const baseUrl = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "BRANDORA",
    url: baseUrl,
    potentialAction: {
      "@type": "SearchAction",
      target: `${baseUrl}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildBreadcrumbSchema(
  items: { name: string; path: string }[]
) {
  const baseUrl = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.path.startsWith("http")
        ? item.path
        : `${baseUrl}${item.path.startsWith("/") ? item.path : `/${item.path}`}`,
    })),
  };
}

export function buildBrandSchema(brand: Brand) {
  const baseUrl = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "Brand",
    name: brand.name,
    description: brand.description || brand.tagline,
    url: `${baseUrl}/brands/${brand.slug}`,
    ...(brand.officialUrl ? { sameAs: [brand.officialUrl] } : {}),
  };
}

export function buildProductSchema(product: Product, brand: Brand) {
  const baseUrl = getSiteUrl();
  const availabilityUrl =
    product.availability === "Out of Stock"
      ? "https://schema.org/OutOfStock"
      : product.availability === "Limited Edition"
      ? "https://schema.org/LimitedAvailability"
      : "https://schema.org/InStock";

  const schema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.description,
    category: product.category,
    brand: {
      "@type": "Brand",
      name: brand.name,
    },
    offers: {
      "@type": "Offer",
      price: Number(product.price).toFixed(2),
      priceCurrency: product.currency || "USD",
      availability: availabilityUrl,
      url: `${baseUrl}/products/${product.slug}`,
      seller: {
        "@type": "Organization",
        name: product.offers?.[0]?.merchant || brand.name,
      },
    },
  };

  if (product.reviewCount > 0 && product.rating > 0) {
    schema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: product.rating.toFixed(1),
      reviewCount: product.reviewCount,
    };
  }

  return schema;
}

export function buildArticleSchema(article: EditorialGuide) {
  const baseUrl = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.metaDescription,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    author: {
      "@type": "Organization",
      name: article.author || "BRANDORA",
    },
    publisher: {
      "@type": "Organization",
      name: "BRANDORA",
      logo: {
        "@type": "ImageObject",
        url: `${baseUrl}/logos/app-icon.svg`,
      },
    },
    mainEntityOfPage: `${baseUrl}/guides/${article.slug}`,
  };
}
