import type { MetadataRoute } from "next";
import {
  CORE_CATEGORY_SLUGS,
  COUNTRY_SEO_TARGETS,
  evaluateIndexability,
  getSiteUrl,
} from "@/lib/seo/config";
import {
  getCategorySeoData,
  getCountrySeoData,
  getEditorialGuides,
  getPublicApprovedBrands,
  getPublicPublishedProducts,
} from "@/lib/seo/data";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    "/",
    "/brands",
    "/products",
    "/categories",
    "/countries",
    "/guides",
    "/discover",
    "/trending",
    "/trends",
    "/deals",
    "/advertise",
    "/pricing",
    "/join",
    "/partnerships",
    "/community",
    "/community/creators",
    "/business-network",
    "/business-network/opportunities",
    "/explore/fashion-discovery",
    "/explore/electronics-discovery",
    "/explore/beauty-discovery",
    "/explore/lifestyle-discovery",
    "/explore/global-brand-discovery",
    "/legal",
    "/legal/report-ip",
    "/legal/privacy-policy",
    "/legal/terms-and-conditions",
    "/legal/cookie-policy",
    "/legal/advertising-policy",
    "/legal/affiliate-disclosure",
    "/legal/brand-verification-policy",
    "/legal/refund-policy",
    "/legal/copyright-policy",
    "/legal/acceptable-use-policy",
    "/legal/contact-and-support",
  ].map((path) => ({
    url: `${baseUrl}${path === "/" ? "" : path}`,
    lastModified: now,
    changeFrequency: path === "/" ? "daily" : "weekly",
    priority: path === "/" ? 1.0 : 0.8,
  }));

  const [brands, products, guides, categoryResults, countryResults] =
    await Promise.all([
      getPublicApprovedBrands(),
      getPublicPublishedProducts(),
      getEditorialGuides(),
      Promise.all(CORE_CATEGORY_SLUGS.map((c) => getCategorySeoData(c.slug))),
      Promise.all(COUNTRY_SEO_TARGETS.map((c) => getCountrySeoData(c.slug))),
    ]);

  const categoryEntries: MetadataRoute.Sitemap = categoryResults
    .filter((cat): cat is NonNullable<typeof cat> => {
      if (!cat) return false;
      return evaluateIndexability({
        brandCount: cat.brands.length,
        productCount: cat.products.length,
        uniqueContentLength: cat.description.length,
      }).index;
    })
    .map((cat) => ({
      url: `${baseUrl}/categories/${cat.slug}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    }));

  const countryEntries: MetadataRoute.Sitemap = countryResults
    .filter((c): c is NonNullable<typeof c> => {
      if (!c) return false;
      return evaluateIndexability({
        brandCount: c.brands.length,
        productCount: c.products.length,
        uniqueContentLength: c.description.length,
      }).index;
    })
    .map((c) => ({
      url: `${baseUrl}/countries/${c.slug}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.75,
    }));

  const guideEntries: MetadataRoute.Sitemap = guides.map((g) => ({
    url: `${baseUrl}/guides/${g.slug}`,
    lastModified: new Date(g.updatedAt),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  const brandEntries: MetadataRoute.Sitemap = brands.map((b) => ({
    url: `${baseUrl}/brands/${b.slug}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.85,
  }));

  const productEntries: MetadataRoute.Sitemap = products.map((p) => ({
    url: `${baseUrl}/products/${p.slug}`,
    lastModified: new Date(p.createdAt || now),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [
    ...staticRoutes,
    ...categoryEntries,
    ...countryEntries,
    ...guideEntries,
    ...brandEntries,
    ...productEntries,
  ];
}
