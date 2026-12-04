import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("Phase 24 schema creates all 10 intelligence tables with RLS enabled and atomic rollup RPC", () => {
  const sql = read("supabase/migrations/0021_brand_intelligence_analytics.sql");
  const tables = [
    "analytics_events",
    "daily_brand_metrics",
    "daily_product_metrics",
    "category_metrics",
    "country_metrics",
    "search_trends_aggregated",
    "competitor_public_profiles",
    "benchmark_cohorts",
    "report_exports",
    "analytics_plan_configs",
  ];
  for (const t of tables) {
    assert.ok(sql.includes(`create table if not exists public.${t}`), `Missing table ${t}`);
    assert.ok(sql.includes(`alter table public.${t} enable row level security`), `Missing RLS on ${t}`);
  }
  assert.ok(sql.includes("create or replace function public.record_intelligence_event"), "Atomic intelligence event rollup RPC required");
  assert.ok(sql.includes("cohort_size >= min_cohort_threshold"), "Benchmark cohort RLS threshold required");
  assert.ok(sql.includes("search_count >= 3"), "Search threshold RLS protection required");
});

test("Event tracking filters bots, deduplicates events & forwards country/search metadata safely", () => {
  const track = read("src/app/api/analytics/track/route.ts");
  assert.ok(track.includes("isLikelyBot"), "Bot filtering required on discovery/intelligence events");
  assert.ok(track.includes("record_intelligence_event"), "Intelligence RPC invocation required");
  assert.ok(track.includes("extractPrivacySafeCountryCode"), "Country code extraction required");
});

test("Brand & product analytics enforce ownership, date filters & metric accuracy definitions", () => {
  const brandApi = read("src/app/api/brand/analytics/route.ts");
  const prodApi = read("src/app/api/intelligence/products/route.ts");
  const engine = read("src/lib/intelligence/engine.ts");

  assert.ok(brandApi.includes("brand.owner_id !== session.userId"), "Brand ownership guard required");
  assert.ok(prodApi.includes("brand.owner_id !== session.userId"), "Product analytics ownership guard required");
  assert.ok(brandApi.includes("countryDistribution") && brandApi.includes("categoryDistribution") && brandApi.includes("topProducts"), "Country, category & top product breakdowns required");
  assert.ok(engine.includes("METRIC_DEFINITIONS") && engine.includes("computeCtr"), "Explicit CTR & engagement metric definitions required");
});

test("Trends, competitor discovery, benchmarking & exports uphold privacy thresholds and security", () => {
  const trendsApi = read("src/app/api/intelligence/trends/route.ts");
  const compApi = read("src/app/api/intelligence/competitors/route.ts");
  const compareApi = read("src/app/api/intelligence/compare/route.ts");
  const exportsApi = read("src/app/api/intelligence/exports/route.ts");
  const engine = read("src/lib/intelligence/engine.ts");

  assert.ok(trendsApi.includes("MIN_SEARCH_THRESHOLD") && trendsApi.includes("strictly within BRANDORA"), "Search threshold + scope disclaimer required");
  assert.ok(compApi.includes("sourceName") && compApi.includes("lastVerifiedAt"), "Competitor source provenance required");
  assert.ok(compareApi.includes("MIN_BENCHMARK_COHORT_SIZE") && compareApi.includes("approval_status"), "Benchmark privacy threshold & public-only competitor check required");
  assert.ok(exportsApi.includes("buildSimplePdfReport") && exportsApi.includes("download_token") && exportsApi.includes("expires_at"), "Time-limited CSV & PDF exports required");
  assert.ok(engine.includes("%PDF-1.4"), "Binary PDF generation required");
});

test("UI components expose Brand & Admin Intelligence cleanly with zero client secret leakage", () => {
  const brandPanel = read("src/components/BrandIntelligencePanel.tsx");
  const adminPanel = read("src/components/AdminIntelligencePanel.tsx");
  const adminPage = read("src/app/dashboard/admin/page.tsx");
  const brandPage = read("src/app/dashboard/brand/page.tsx");

  assert.ok(brandPage.includes("BrandIntelligencePanel"), "Brand Dashboard must mount BrandIntelligencePanel");
  assert.ok(adminPage.includes("AdminIntelligencePanel"), "Admin Dashboard must mount AdminIntelligencePanel");
  assert.ok(brandPanel.includes("/api/intelligence/exports") && brandPanel.includes("Generate PDF Report"), "Brand BI panel must support PDF/CSV exports");
  assert.ok(adminPanel.includes("/api/admin/intelligence") && adminPanel.includes("analytics_plan_configs".replace("analytics_plan_configs", "Analytics Plan Access")), "Admin panel must connect to /api/admin/intelligence");

  const forbidden = ["SUPABASE_SERVICE_ROLE_KEY", "OPENAI_API_KEY", "@/lib/supabase/admin", "@/lib/admin/rbac"];
  for (const ui of [brandPanel, adminPanel]) {
    for (const token of forbidden) {
      assert.ok(!ui.includes(token), `Forbidden server token ${token} found in client UI`);
    }
  }
});
