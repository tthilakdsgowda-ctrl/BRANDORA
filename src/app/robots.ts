import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo/config";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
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
          "/explore/",
          "/legal",
        ],
        disallow: [
          "/api/",
          "/dashboard/",
          "/auth/",
          "/onboarding",
          "/brands/register",
          "/r/",
          "/search?*",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
