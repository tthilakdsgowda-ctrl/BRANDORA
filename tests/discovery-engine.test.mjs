/**
 * BRANDORA — Discovery Engine, Search, Price Comparison & AI Assistant Tests
 *
 * Run against running server (`npm run dev`):
 *   node tests/discovery-engine.test.mjs
 */

import assert from "node:assert/strict";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

async function req(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, options);
  const data = await res.json();
  return { status: res.status, data };
}

async function run() {
  // 1. Brand partial name search
  const partialBrand = await req("/api/discovery/search?q=Nord");
  assert.equal(partialBrand.status, 200);
  assert.ok(
    partialBrand.data.brands.some((b) => b.name === "Nordic Atelier"),
    "Partial match 'Nord' should return Nordic Atelier"
  );

  // 2. Country search
  const countrySearch = await req("/api/discovery/search?country=Germany");
  assert.equal(countrySearch.status, 200);
  assert.ok(countrySearch.data.brands.every((b) => b.country === "Germany"));

  // 3. Product filters (category + price + sorting)
  const prodFilter = await req(
    "/api/discovery/search?category=Home&maxPrice=280&sort=price-asc"
  );
  assert.equal(prodFilter.status, 200);
  assert.ok(prodFilter.data.products.length >= 2);
  assert.ok(
    prodFilter.data.products[0].price <= prodFilter.data.products[1].price,
    "Products must be sorted price ascending"
  );

  // 4. Autocomplete suggestions
  const sug = await req("/api/discovery/suggestions?q=Velo");
  assert.equal(sug.status, 200);
  assert.ok(sug.data.suggestions.length > 0);

  // 5. Empty search results
  const empty = await req("/api/discovery/search?q=xyznonexistent999");
  assert.equal(empty.status, 200);
  assert.equal(empty.data.totalBrands, 0);
  assert.equal(empty.data.totalProducts, 0);

  // 6. AI Assistant — Honest No-Match ("Find running shoes under $100")
  const aiNoMatch = await req("/api/discovery/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: "Find running shoes under $100." }),
  });
  assert.equal(aiNoMatch.status, 200);
  assert.equal(aiNoMatch.data.found, false);
  assert.equal(aiNoMatch.data.extracted.category, "Sports");
  assert.equal(aiNoMatch.data.extracted.maxPrice, 100);
  assert.equal(aiNoMatch.data.recommendations.length, 0);

  // 7. AI Assistant — Grounded Match ("Headphones under $400")
  const aiMatch = await req("/api/discovery/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: "Headphones under $400" }),
  });
  assert.equal(aiMatch.status, 200);
  assert.equal(aiMatch.data.found, true);
  assert.ok(
    aiMatch.data.recommendations.some(
      (r) => r.slug === "veloce-h1-anc" && r.price === 389
    )
  );

  console.log("All Discovery Engine integration tests passed.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
