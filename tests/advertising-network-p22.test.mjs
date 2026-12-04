import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("Phase 22 schema migration defines all 8 placements, advertiser accounts, and RLS", () => {
  const sql = read("supabase/migrations/0019_global_advertising_network.sql");
  for (const table of [
    "advertiser_accounts",
    "ad_conversion_events",
    "ad_traffic_anomalies",
    "ad_complaints",
    "ad_privacy_settings",
  ]) {
    assert.ok(sql.includes(`create table if not exists public.${table}`), `Missing table ${table}`);
    assert.ok(sql.includes(`alter table public.${table} enable row level security`), `Missing RLS on ${table}`);
  }
  for (const placement of [
    "'homepage'",
    "'brand'",
    "'product'",
    "'category'",
    "'search'",
    "'community'",
    "'country'",
    "'business_network'",
  ]) {
    assert.ok(sql.includes(placement), `Missing placement ${placement} in schema`);
  }
  for (const status of ["'draft'", "'pending_review'", "'approved'", "'rejected'", "'scheduled'", "'active'", "'paused'", "'completed'", "'cancelled'"]) {
    assert.ok(sql.includes(status), `Missing campaign status ${status}`);
  }
  assert.ok(sql.includes("enforce_campaign_activation_guard"), "Activation guard trigger must remain present");
});

test("Controlled advertisement delivery enforces budget caps, dates, frequency caps & organic separation", () => {
  const delivery = read("src/app/api/advertisements/route.ts");
  assert.ok(delivery.includes("campaigns.campaign_status\", \"active\""), "Only active campaigns allowed");
  assert.ok(delivery.includes("campaigns.payment_status\", \"confirmed\""), "Only paid campaigns allowed");
  assert.ok(delivery.includes("spent_cents") && delivery.includes("budget_cents"), "Budget exhaustion check required");
  assert.ok(delivery.includes("frequency_cap_per_session"), "Session frequency cap enforcement required");
  assert.ok(delivery.includes("inventoryLimit"), "Placement inventory limit enforcement required");
  assert.ok(delivery.includes("disclosureLabel: \"Sponsored\""), "Explicit Sponsored disclosure required");
});

test("Payment checkout, webhook deduplication & refund failure guards remain strict", () => {
  const stripeHook = read("src/app/api/advertising/webhooks/stripe/route.ts");
  const razorpayHook = read("src/app/api/payments/webhooks/razorpay/route.ts");
  const router = read("src/lib/payments/providerRouter.ts");

  assert.ok(stripeHook.includes("verifyStripeWebhookSignature"), "Stripe signature verification required");
  assert.ok(stripeHook.includes("alreadyProcessed") && stripeHook.includes("handleFailedPayment"), "Idempotent webhook + failed payment handler required");
  assert.ok(razorpayHook.includes("verifyRazorpayWebhookSignature") && razorpayHook.includes("alreadyProcessed"), "Razorpay signature + dedup required");
  assert.ok(router.includes("scheduled") && router.includes("processProviderRefund"), "Scheduled start & refund support required");
});

test("Analytics deduplication, invalid traffic anomaly logging, and zero PII exposure", () => {
  const track = read("src/app/api/analytics/track/route.ts");
  const analytics = read("src/app/api/advertising/analytics/route.ts");

  assert.ok(track.includes("ad_traffic_anomalies"), "Traffic anomaly logging required");
  assert.ok(track.includes("isLikelyBot"), "Automated traffic filtering required");
  assert.ok(track.includes("ad_conversion_events"), "Conversion tracking required");
  assert.ok(analytics.includes("remainingBudgetCents"), "Remaining budget computation required");
  assert.ok(analytics.includes("format === \"csv\""), "Downloadable CSV report required");
  assert.ok(!analytics.includes("profiles(email") && !analytics.includes("user_agent"), "Advertiser analytics must not expose customer PII");
});

test("Advertiser auth, admin panel, and placement UI integration follow client secret rules", () => {
  const advAuth = read("src/lib/advertising/auth.ts");
  const advDash = read("src/app/dashboard/advertising/page.tsx");
  const adminPanel = read("src/components/AdminAdvertisingPanel.tsx");
  const adminPage = read("src/app/dashboard/admin/page.tsx");

  assert.ok(advAuth.includes("suspended") && advAuth.includes("restricted"), "Suspended/restricted advertisers must be blocked");
  assert.ok(adminPage.includes("AdminAdvertisingPanel"), "Admin dashboard must mount AdminAdvertisingPanel");
  assert.ok(adminPanel.includes("/api/admin/advertising") && adminPanel.includes("/api/advertising/refund"), "Admin panel must integrate moderation & refund endpoints");
  assert.ok(advDash.includes("/api/advertising/advertisers") && advDash.includes("/api/advertising/complaints"), "Advertiser dashboard must support onboarding & complaints");

  const forbidden = ["SUPABASE_SERVICE_ROLE_KEY", "OPENAI_API_KEY", "@/lib/supabase/admin", "@/lib/admin/rbac"];
  for (const uiFile of [
    "src/app/dashboard/advertising/page.tsx",
    "src/components/AdminAdvertisingPanel.tsx",
    "src/components/SponsoredAdSlot.tsx",
    "src/app/advertise/page.tsx",
  ]) {
    const content = read(uiFile);
    for (const token of forbidden) {
      assert.ok(!content.includes(token), `Forbidden server secret/import ${token} found in ${uiFile}`);
    }
  }
});
