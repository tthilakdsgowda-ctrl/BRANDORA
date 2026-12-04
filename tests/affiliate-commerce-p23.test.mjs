import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("Affiliate commerce migration 0020 adds Rakuten, merchant fields, link health, bot/dedup columns & RLS", () => {
  const sql = read("supabase/migrations/0020_global_affiliate_commerce.sql");
  assert.ok(sql.includes("rakuten_advertising"), "Rakuten Advertising network must be seeded");
  assert.ok(sql.includes("custom_partner"), "Custom approved network support required");
  assert.ok(sql.includes("supported_currencies"), "Merchant supported currencies column required");
  assert.ok(sql.includes("commission_type"), "Fixed vs percentage commission type required");
  assert.ok(sql.includes("link_health_status"), "Broken link health tracking required");
  assert.ok(sql.includes("is_bot_suspected") && sql.includes("is_duplicate") && sql.includes("is_valid"), "Bot filtering & duplicate click tracking columns required");
  assert.ok(sql.includes("'adjusted'") && sql.includes("'cancelled'"), "Adjusted and cancelled conversion statuses required");
  assert.ok(sql.includes("create table if not exists public.affiliate_privacy_settings"), "Privacy settings table required");
  assert.ok(sql.includes("alter table public.affiliate_privacy_settings enable row level security"), "RLS required on affiliate_privacy_settings");
});

test("Redirect tracker enforces rate limits, open-redirect checks, bot filtering, deduplication & privacy opt-out", () => {
  const redirectRoute = read("src/app/r/[code]/route.ts");
  assert.ok(redirectRoute.includes("isValidAdDestinationUrl"), "Open-redirect destination guard required");
  assert.ok(redirectRoute.includes("checkPublicRateLimit"), "Click rate limiting required");
  assert.ok(redirectRoute.includes("isSuspectedBotUserAgent"), "Bot UA filtering required");
  assert.ok(redirectRoute.includes("brandora_aff_optout=1"), "Customer privacy opt-out must be respected");
  assert.ok(redirectRoute.includes("is_duplicate"), "Duplicate hourly click protection required");
  assert.ok(redirectRoute.includes("country_code"), "Country attribution column required");
});

test("Affiliate networks, link checker, webhooks & imports handle fixed/percentage, FX & reversals safely", () => {
  const lib = read("src/lib/affiliate/networks.ts");
  const linksApi = read("src/app/api/affiliate/links/route.ts");
  const webhookApi = read("src/app/api/affiliate/webhooks/[network]/route.ts");
  const importApi = read("src/app/api/affiliate/conversions/import/route.ts");

  assert.ok(lib.includes("calculateCommissionCents") && lib.includes("convertToUsdEquivalentCents"), "Fixed/percentage & currency conversion helpers required");
  assert.ok(linksApi.includes("check_health") && linksApi.includes("broken"), "Broken link detection action required");
  assert.ok(webhookApi.includes("verifyAffiliateWebhookSignature") && webhookApi.includes("deduplicated: true"), "Signed webhook verification + idempotent deduplication required");
  assert.ok(importApi.includes("adjustment_delta_cents") && importApi.includes("writeAdminAuditLog"), "Adjustment audit logging required");
});

test("Affiliate analytics distinguishes estimated vs confirmed earnings & exposes merchant/brand/product/country breakdowns", () => {
  const lib = read("src/lib/affiliate/networks.ts");
  const analyticsApi = read("src/app/api/affiliate/analytics/route.ts");
  assert.ok(lib.includes("validClicks"), "Valid clicks count required");
  assert.ok(lib.includes("estimatedPendingCents") && lib.includes("confirmedEarningsCents"), "Estimated vs confirmed distinction required");
  assert.ok(analyticsApi.includes("byMerchant") && analyticsApi.includes("byBrand") && analyticsApi.includes("byProduct") && analyticsApi.includes("byCountry"), "All 4 revenue breakdowns required");
  assert.ok(analyticsApi.includes("report === \"countries\"") && analyticsApi.includes("report === \"brands\""), "CSV export for brands & countries required");
});

test("Affiliate UI components keep all secrets server-side and display clear merchant checkout disclosures", () => {
  const shelf = read("src/components/AffiliateProductShelf.tsx");
  const consolePage = read("src/app/dashboard/affiliate/page.tsx");

  assert.ok(shelf.includes("BRANDORA does not process this purchase"), "External merchant checkout disclosure required");
  assert.ok(shelf.includes("/api/affiliate/privacy"), "Customer opt-out UI required");
  assert.ok(consolePage.includes("check_health") && consolePage.includes("Estimated") && consolePage.includes("Confirmed"), "Admin console health check + estimated/confirmed labels required");

  const forbidden = [
    "AFFILIATE_AMAZON_SECRET_KEY",
    "AFFILIATE_CJ_API_TOKEN",
    "AFFILIATE_AWIN_API_TOKEN",
    "AFFILIATE_IMPACT_AUTH_TOKEN",
    "AFFILIATE_RAKUTEN_API_TOKEN",
    "SUPABASE_SERVICE_ROLE_KEY",
    "@/lib/supabase/admin",
    "@/lib/admin/rbac",
  ];
  for (const ui of [shelf, consolePage]) {
    for (const secretToken of forbidden) {
      assert.ok(!ui.includes(secretToken), `Forbidden server token ${secretToken} found in affiliate client UI`);
    }
  }
});
