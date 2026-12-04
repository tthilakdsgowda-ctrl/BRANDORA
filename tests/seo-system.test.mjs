/**
 * BRANDORA — SEO & Global Search Visibility Test Suite (Phase 12)
 *
 * Run against a running Next.js server (`npm run dev` or `npm run start`):
 *   node tests/seo-system.test.mjs
 */

import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

async function fetchText(path) {
  const res = await fetch(`${BASE}${path}`);
  const text = await res.text();
  return { status: res.status, text, headers: res.headers };
}

async function run() {
  // 1. robots.txt verification
  const robots = await fetchText("/robots.txt");
  assert.equal(robots.status, 200, "/robots.txt must return 200");
  assert.ok(robots.text.includes("Disallow: /api/"), "robots.txt must disallow /api/");
  assert.ok(robots.text.includes("Disallow: /dashboard/"), "robots.txt must disallow /dashboard/");
  assert.ok(robots.text.toLowerCase().includes("sitemap:"), "robots.txt must reference Sitemap");

  // 2. sitemap.xml verification
  const sitemap = await fetchText("/sitemap.xml");
  assert.equal(sitemap.status, 200, "/sitemap.xml must return 200");
  assert.ok(sitemap.text.includes("<urlset"), "sitemap.xml must contain <urlset>");
  assert.ok(sitemap.text.includes("/brands/"), "sitemap.xml must list approved brand URLs");
  assert.ok(sitemap.text.includes("/products/"), "sitemap.xml must list published product URLs");
  assert.ok(sitemap.text.includes("/categories/fashion"), "sitemap.xml must list category SEO URLs");
  assert.ok(sitemap.text.includes("/guides/"), "sitemap.xml must list editorial guides");

  // 3. Indexable SEO pages: Metadata, Canonical, OG, Twitter, Schema.org JSON-LD
  const indexablePages = [
    "/",
    "/categories/fashion",
    "/categories/electronics",
    "/countries",
    "/countries/japanese-brands",
    "/guides",
    "/guides/how-to-discover-verified-global-brands",
  ];

  for (const path of indexablePages) {
    const page = await fetchText(path);
    assert.equal(page.status, 200, `SEO page ${path} must return 200`);
    assert.ok(/<title>[^<]+<\/title>/i.test(page.text), `${path} missing <title>`);
    assert.ok(/<meta\s+name="description"/i.test(page.text), `${path} missing meta description`);
    assert.ok(/<link\s+rel="canonical"/i.test(page.text), `${path} missing canonical link`);
    assert.ok(/property="og:title"/i.test(page.text), `${path} missing Open Graph og:title`);
    assert.ok(/name="twitter:card"/i.test(page.text), `${path} missing Twitter card meta`);
    assert.ok(/application\/ld\+json/i.test(page.text), `${path} missing Schema.org JSON-LD`);
  }

  // 4. Country page without approved brands (Indian Brands in sample catalog -> noindex, follow)
  const indiaPage = await fetchText("/countries/indian-brands");
  assert.equal(indiaPage.status, 200);
  assert.ok(
    /content="[^"]*noindex/i.test(indiaPage.text),
    "Empty country directory must emit noindex to avoid thin programmatic SEO indexing"
  );

  // 5. Private/search pages enforce noindex
  for (const path of ["/search", "/auth"]) {
    const res = await fetchText(path);
    assert.equal(res.status, 200);
    assert.ok(/noindex/i.test(res.text), `${path} must emit noindex`);
  }

  // 6. SEO analytics endpoint rejects unauthenticated calls (401/503)
  const seoApi = await fetch(`${BASE}/api/seo/analytics`);
  assert.ok([401, 503].includes(seoApi.status));

  console.log("SEO & Global Search Visibility checks passed.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
