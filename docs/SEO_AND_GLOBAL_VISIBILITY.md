# BRANDORA — Technical SEO & Global Search Visibility System (Phase 12)

Technical SEO, structured data, programmatic indexability governance, international hreflang architecture, Core Web Vitals optimization, and Google Search Console / GA4 integration for BRANDORA.

---

## 1. Technical SEO & Clean Architecture

- **Root Metadata ([layout.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/layout.tsx))**: Sets `metadataBase`, sitewide canonical URL, Open Graph (`summary_large_image`), Twitter Cards, Google Search Console HTML verification meta (`NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`), and sitewide `Organization` + `WebSite` JSON-LD schemas.
- **Robots & Dynamic XML Sitemap ([robots.ts](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/robots.ts), [sitemap.ts](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/sitemap.ts))**:
  - `robots.txt` allows crawling of public discovery routes while disallowing `/api/`, `/dashboard/`, `/auth/`, `/onboarding`, `/brands/register`, `/r/`, and `/search?*`.
  - `sitemap.xml` dynamically emits only approved, public, non-empty pages passing `evaluateIndexability()`.
- **Noindex Wrappers**: [search/layout.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/search/layout.tsx), [dashboard/layout.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/dashboard/layout.tsx), and [auth/layout.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/auth/layout.tsx) emit `noindex` directives cleanly.
- **Brand & Product Detail Pages ([brands/[slug]/page.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/brands/%5Bslug%5D/page.tsx), [products/[slug]/page.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/products/%5Bslug%5D/page.tsx))**: Dynamic `generateMetadata()`, canonical URLs, visual breadcrumbs + `BreadcrumbList`, `Brand` schema, and `Product` + `Offer` JSON-LD matching live price/currency/availability.

---

## 2. Category, Country, Editorial & Programmatic SEO

- **Categories ([categories/[slug]/page.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/categories/%5Bslug%5D/page.tsx))**: Clean URLs for Fashion, Electronics, Beauty, Sports, Lifestyle, Home, Jewellery, and Accessories backed by real approved brands & products + cross-category internal linking.
- **Countries & International SEO ([countries/page.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/countries/page.tsx), [countries/[slug]/page.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/countries/%5Bslug%5D/page.tsx))**: Dedicated regional landing pages (`Indian Brands`, `American Brands`, `Japanese Brands`, `British Brands`, `German Brands`) with currency labels and genuine `hreflang` alternates (`en-IN`, `en-US`, `en-JP`, `en-GB`, `en-DE`, `x-default`).
- **Editorial Guides ([guides/page.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/guides/page.tsx), [guides/[slug]/page.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/app/guides/%5Bslug%5D/page.tsx))**: Supports Articles, Brand Discovery Stories, and Category Guides sourced from `platform_content` (`editorial`/`collection`) and built-in guides with `Article` JSON-LD.
- **Programmatic Indexability Gate (`evaluateIndexability()` in [config.ts](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/lib/seo/config.ts))**: Enforces `brandCount + productCount >= 1`, minimum unique descriptive copy, and non-duplicate status before allowing `index: true` or inclusion in `sitemap.xml`.

---

## 3. Performance, Core Web Vitals & Analytics

- **Next.js Config ([next.config.ts](file:///c:/Users/Lenovo/Desktop/BRANDORA/next.config.ts))**: Enables Gzip/Brotli compression, disables `X-Powered-By`, configures AVIF/WebP responsive images, and applies immutable browser cache headers on `/logos/*`. Uses `display: "swap"` on `Manrope` and `Inter` Google Fonts to eliminate FOIT/CLS.
- **Privacy-First GA4 ([GoogleAnalytics.tsx](file:///c:/Users/Lenovo/Desktop/BRANDORA/src/components/GoogleAnalytics.tsx))**: Loads GA4 (`anonymize_ip: true`) only after explicit user consent and when `NEXT_PUBLIC_GA_MEASUREMENT_ID` is configured.
- **Organic Search Telemetry (`GET /api/seo/analytics`)**: Reports real `discovery_events` search queries, landing page views, outbound conversions, and Google Search Console configuration status without fabricating GSC impressions.

---

## 4. Google Search Console Verification & Sitemap Submission Guide

1. Set `NEXT_PUBLIC_SITE_URL=https://your-production-domain.com` in `.env.local`.
2. Add your domain in **Google Search Console → URL Prefix / Domain Property**, copy the HTML meta verification token, and set:
   ```env
   NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=<your-token>
   GSC_PROPERTY_URL=https://your-production-domain.com
   ```
3. Redeploy so `<meta name="google-site-verification" ...>` renders in `<head>`.
4. Click **Verify** in Google Search Console, then open **Indexing → Sitemaps** and submit `sitemap.xml`.
5. Monitor **Pages (Index Coverage)** and **Performance (Search Queries)** directly in Search Console. Indexing is never claimed until verified in Search Console.

---

## 5. SEO Testing Report & Runtime Status

- **Static Verification (`verify_seo_system.py`)**: Verifies file existence, TypeScript `@/` import resolution, `generateMetadata` / `JsonLd` / `canonical` / `robots` / `sitemap` symbols across routes, and clean internal `<Link>` targets.
- **Live HTTP / Lighthouse / Schema Validator Tests (`tests/seo-system.test.mjs`)**: Automated checks covering `/robots.txt`, `/sitemap.xml`, SSR HTML `<title>`, `<meta name="description">`, `<link rel="canonical">`, JSON-LD scripts, `noindex` headers/meta tags, and `/api/seo/analytics` RBAC. *Note: Node.js is not installed in this local sandbox, so live Next.js server rendering and Lighthouse runs must be executed in a Node.js environment.*
